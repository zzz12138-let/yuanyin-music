/**
 * 账号体系：验证码、注册、三种登录方式、找回密码。
 * v0.11 增量：强密码、注册开关、账号锁定 15 分钟、温和文案。
 */
const env = require('../config/env');
const userModel = require('../models/userModel');
const settingService = require('../services/settingService');
const { hashPassword, verifyPassword } = require('../utils/password');
const { isStrongPassword } = require('../utils/security');
const { signToken } = require('../utils/jwt');
const logger = require('../utils/logger');
const { ok, badRequest, unauthorized, forbidden, notFound, serviceUnavailable } = require('../utils/http');
const {
  validatePhone,
  validateUsername,
  validatePassword,
  validateNickname,
  isUsername,
  assert,
} = require('../utils/validate');
const { SMS, USER, LOGIN } = require('../utils/constants');
const smsStore = require('../utils/rateLimitStore');
const { mapUser } = require('../utils/mappers');
const { cooldownText } = require('../utils/time');
const socialService = require('../services/socialService');

// 验证码内存存储：phone -> { code, expireAt }
const codeStore = new Map();

/** 校验并消费验证码 */
function consumeCode(phone, code) {
  const record = codeStore.get(phone);
  if (!record) throw badRequest('请先获取短信验证码');
  if (record.expireAt <= Date.now()) {
    codeStore.delete(phone);
    throw badRequest('验证码已过期，重新获取一个吧');
  }
  if (String(code || '').trim() !== record.code) throw badRequest('验证码不太对，检查一下再试试吧');
  codeStore.delete(phone);
}

/** 发送验证码（模拟） */
async function sendSms(req, res) {
  const phone = validatePhone(req.body.phone);
  const cooldown = smsStore.canSendSms(phone);
  if (!cooldown.allowed) {
    throw badRequest(`验证码发得有点勤，${cooldown.retryAfterSeconds} 秒后再试试吧`);
  }

  const code = env.sms.defaultCode;
  codeStore.set(phone, { code, expireAt: Date.now() + SMS.EXPIRE_MINUTES * 60 * 1000 });
  smsStore.markSmsSent(phone);

  // 仅开发环境回传验证码；生产必须走真实短信网关，且 DEBUG=false
  if (env.debug) {
    return ok(
      res,
      { code, expireIn: SMS.EXPIRE_MINUTES * 60, resendAfter: 60 },
      '验证码已发送（模拟短信，请查看返回的 code）'
    );
  }
  logger.info(`[SMS] 已向 ${phone.slice(0, 3)}****${phone.slice(-4)} 下发验证码，有效期 ${SMS.EXPIRE_MINUTES} 分钟`);
  return ok(res, { expireIn: SMS.EXPIRE_MINUTES * 60, resendAfter: 60 }, '验证码已发送');
}

function buildLoginResult(user) {
  const token = signToken(user);
  const cooldown = cooldownText(user.nickname_modify_time, USER.NICKNAME_COOLDOWN_DAYS, '修改昵称');
  return { token, user: mapUser(user), nicknameCooldown: cooldown };
}

/** 锁定校验：锁定期内即使密码正确也不允许登录 */
function assertNotLocked(user) {
  const until = user.login_locked_until ? new Date(user.login_locked_until) : null;
  if (until && until.getTime() > Date.now()) {
    const minutes = Math.max(1, Math.ceil((until.getTime() - Date.now()) / 60000));
    throw forbidden(`密码错误次数过多，账号暂时锁定，请 ${minutes} 分钟后再试`);
  }
}

/** 处理密码错误：累计 5 次锁定 15 分钟 */
async function handlePasswordFailure(user) {
  const state = await userModel.recordLoginFailure(user.user_id, LOGIN.MAX_FAIL, LOGIN.LOCK_MINUTES);
  const until = state.login_locked_until ? new Date(state.login_locked_until) : null;
  if (until && until.getTime() > Date.now()) {
    throw forbidden(`密码连续错误 ${LOGIN.MAX_FAIL} 次，账号已锁定 ${LOGIN.LOCK_MINUTES} 分钟`);
  }
  const left = Math.max(1, LOGIN.MAX_FAIL - Number(state.login_fail_count));
  throw unauthorized(`账号或密码错误，还可以尝试 ${left} 次`);
}

/** 注册 */
async function register(req, res) {
  if (!(await settingService.isEnabled('register_enabled'))) {
    throw forbidden('注册暂时关闭，稍后再来看看吧');
  }

  const phone = validatePhone(req.body.phone);
  const username = validateUsername(req.body.username);
  const nickname = validateNickname(req.body.nickname);
  const password = validatePassword(req.body.password);
  if (req.body.confirmPassword !== undefined) {
    assert(req.body.confirmPassword === password, '两次输入的密码不一样，检查一下吧');
  }

  if (await userModel.isUsernameTaken(username)) throw badRequest('这个用户名已经有人用了，换一个吧');
  if (await userModel.isPhoneTaken(phone)) throw badRequest('这个手机号已经注册过了，直接登录吧');
  consumeCode(phone, req.body.code);

  const hashed = await hashPassword(password);
  const user = await userModel.create({ username, password: hashed, phone, nickname });
  if (!user) throw new Error('创建用户失败');

  return ok(res, buildLoginResult(user), '注册成功，欢迎来到源起音乐');
}

/**
 * 登录，支持三种方式：
 * - loginType=sms              手机号 + 验证码
 * - loginType=phone_password   手机号 + 密码
 * - loginType=username_password 用户名 + 密码
 */
async function login(req, res) {
  const loginType = String(req.body.loginType || 'password');
  const rawPassword = String(req.body.password || '');
  let user = null;

  if (loginType === 'sms') {
    const phone = validatePhone(req.body.phone || req.body.account);
    consumeCode(phone, req.body.code);
    user = await userModel.findByPhone(phone);
    if (!user) throw unauthorized('这个手机号还没有注册，先注册一个吧');
  } else if (loginType === 'phone_password') {
    const phone = validatePhone(req.body.phone || req.body.account);
    user = await userModel.findByPhone(phone);
    if (!user) throw unauthorized('账号或密码错误，检查一下再试试吧');
    assertNotLocked(user);
    if (!(await verifyPassword(rawPassword, user.password))) {
      await handlePasswordFailure(user);
    }
  } else if (loginType === 'username_password' || loginType === 'password') {
    const username = String(req.body.username || req.body.account || '').trim();
    if (!username) throw badRequest('请输入用户名');
    user = await userModel.findByUsername(username);
    if (!user) throw unauthorized('账号或密码错误，检查一下再试试吧');
    assertNotLocked(user);
    if (!(await verifyPassword(rawPassword, user.password))) {
      await handlePasswordFailure(user);
    }
  } else {
    throw badRequest('不支持的登录方式');
  }

  if (user.delete_status === USER.DELETE_STATUS.DELETED) throw unauthorized('该账号已注销');
  if (user.status === USER.STATUS.BANNED) throw forbidden('账号已被永久封禁');

  // P0：管理员账号必须使用强密码密码登录，短信登录不作为后台入口
  if (Number(user.is_admin) === 1) {
    if (loginType === 'sms') throw forbidden('管理员请使用密码登录后台');
    if (!isStrongPassword(rawPassword)) {
      throw forbidden('管理员密码强度不足，请先修改为 8-20 位字母+数字组合');
    }
  }

  // v0.12：维护模式下仅管理员可登录，便于进入后台恢复站点
  if (Number(user.is_admin) !== 1 && (await settingService.isEnabled('maintenance_mode'))) {
    throw serviceUnavailable('站点正在维护升级，仅管理员可登录');
  }

  // 注销冷静期内登录，自动撤销注销申请
  let reactivated = false;
  if (user.delete_status === USER.DELETE_STATUS.PENDING) {
    await userModel.cancelDeactivate(user.user_id);
    user.delete_status = USER.DELETE_STATUS.NORMAL;
    user.delete_time = null;
    reactivated = true;
  }

  if (Number(user.login_fail_count) > 0 || user.login_locked_until) {
    await userModel.clearLoginFailure(user.user_id);
  }

  const previousIp = String(user.last_login_ip || '').replace('::ffff:', '');
  const currentIp = String(req.ip || '').replace('::ffff:', '');
  const ua = String(req.headers['user-agent'] || '');
  const device = /iPad|Tablet/i.test(ua) ? '平板' : /Mobile|Android|iPhone/i.test(ua) ? '移动端' : '电脑';
  await userModel.recordLogin(user.user_id, currentIp, device);
  if (previousIp && currentIp && previousIp !== currentIp) {
    const isPrivate = /^(127\.|10\.|192\.168\.|::1$|localhost$)/.test(currentIp) || /^172\.(1[6-9]|2\d|3[01])\./.test(currentIp);
    const province = isPrivate ? '本地网络' : String(req.headers['cf-region'] || req.headers['x-region'] || '未知地区').slice(0, 20);
    await socialService.notify(user.user_id, {
      type: 'system',
      title: '异地登录提醒',
      content: `登录时间：${new Date().toLocaleString('zh-CN', { hour12: false })}；IP 归属地：${province}；设备：${device}。非本人操作请及时修改密码。`,
      link: '/settings',
    }).catch(() => {});
  }
  const result = buildLoginResult(user);
  return ok(res, { ...result, reactivated }, reactivated ? '登录成功，已自动撤销注销申请' : '登录成功，欢迎回来');
}

/** 找回密码：手机号 + 验证码直接重置（强密码） */
async function resetPassword(req, res) {
  const phone = validatePhone(req.body.phone);
  const password = validatePassword(req.body.password || req.body.newPassword);
  if (req.body.confirmPassword !== undefined) {
    assert(req.body.confirmPassword === password, '两次输入的密码不一样，检查一下吧');
  }

  const user = await userModel.findByPhone(phone);
  if (!user) throw badRequest('这个手机号还没有注册');
  if (user.delete_status === USER.DELETE_STATUS.DELETED) throw badRequest('该账号已注销');
  consumeCode(phone, req.body.code);

  await userModel.updatePassword(user.user_id, await hashPassword(password));
  return ok(res, null, '密码重置好了，用新密码登录吧');
}

/** 用户名实时查重（注册页使用） */
async function checkUsername(req, res) {
  const username = String(req.query.username || '').trim();
  if (!isUsername(username)) return ok(res, { available: false, reason: '用户名需为4-16位字母、数字或下划线' });
  const taken = await userModel.isUsernameTaken(username);
  return ok(res, { available: !taken, reason: taken ? '这个用户名已经有人用了' : '' });
}

/** 仅用于本地调试：查看当前验证码（生产不要暴露） */
async function peekCode(req, res) {
  if (env.nodeEnv === 'production') throw notFound('接口不存在');
  if (!env.debug) throw forbidden('调试模式已关闭');
  const phone = validatePhone(req.query.phone);
  const record = codeStore.get(phone);
  return ok(res, record ? { code: record.code, expireAt: record.expireAt } : null);
}

module.exports = { sendSms, register, login, resetPassword, checkUsername, peekCode };
