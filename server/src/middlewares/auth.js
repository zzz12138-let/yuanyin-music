/**
 * JWT 鉴权中间件。
 * 除白名单接口外，全部接口必须经过 requireAuth。
 * 每次请求都校验账号状态与密码指纹，确保改密 / 封禁 / 注销即时生效。
 */
const db = require('../config/db');
const { verifyToken } = require('../utils/jwt');
const { passwordFingerprint } = require('../utils/password');
const { unauthorized, forbidden } = require('../utils/http');
const { USER } = require('../utils/constants');

const USER_FIELDS =
  'user_id, username, password, phone, nickname, avatar, bio, creator_tags, creator_tags_updated_at, allow_quiz, status, mute_until, follow_public, reject_stranger_message, is_admin, login_fail_count, login_locked_until, last_login_ip, last_login_at, last_login_device, nickname_modify_time, delete_status, delete_time, created_at, updated_at';

async function findUserById(userId) {
  const rows = await db.query(`SELECT ${USER_FIELDS} FROM \`user\` WHERE user_id = ? LIMIT 1`, [userId]);
  return rows[0] || null;
}

function extractToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  return '';
}

async function requireAuth(req, _res, next) {
  try {
    const token = extractToken(req);
    if (!token) throw unauthorized('先登录一下，才能继续哦');

    let payload;
    try {
      payload = verifyToken(token);
    } catch (err) {
      if (err.name === 'TokenExpiredError') throw unauthorized('登录已过期，请重新登录');
      throw unauthorized('登录状态无效，请重新登录');
    }

    const user = await findUserById(payload.uid);
    if (!user) throw unauthorized('这个账号不存在了');
    if (user.delete_status === USER.DELETE_STATUS.DELETED) throw unauthorized('该账号已注销');
    if (user.status === USER.STATUS.BANNED) throw forbidden('账号已被永久封禁');

    // 密码修改后，旧 token 的指纹不匹配，立即失效
    if (passwordFingerprint(user.password) !== payload.pv) {
      throw unauthorized('密码已修改，请重新登录');
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

/** 发布类接口：禁言 / 封禁账号直接拒绝 */
function requireActiveAccount(req, _res, next) {
  const status = req.user?.status;
  if (status === USER.STATUS.MUTED) {
    const until = req.user.mute_until ? new Date(req.user.mute_until).getTime() : 0;
    if (until && until <= Date.now()) return next();
    return next(forbidden('账号已被禁言，无法发布或修改内容'));
  }
  if (status === USER.STATUS.BANNED) return next(forbidden('账号已被封禁，无法发布或修改内容'));
  if (req.user?.delete_status !== USER.DELETE_STATUS.NORMAL) {
    return next(forbidden('账号处于注销冷静期，撤销注销申请后才能操作'));
  }
  next();
}

/** 管理员接口 */
function requireAdmin(req, _res, next) {
  if (!req.user || req.user.is_admin !== 1) return next(forbidden('仅管理员可访问'));
  next();
}

module.exports = { requireAuth, requireActiveAccount, requireAdmin, findUserById };
