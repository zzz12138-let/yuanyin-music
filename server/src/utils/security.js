/**
 * v0.11 安全校验：
 * - 统一强密码规则（8-20 位，字母 + 数字，弱密码库拦截）
 * - 基础敏感词库（用户名、昵称合规）
 */
const { PASSWORD } = require('./constants');
const { badRequest } = require('./http');

// 基础敏感词库：冒充官方、低俗、引流广告等
// 防冒充词只用于昵称/用户名，不用于普通内容，避免「管理员私密作品」等误判
const IMPERSONATION_WORDS = ['admin', 'administrator', '官方', '客服', '管理員', '管理员', '站长'];
const SENSITIVE_WORDS = [
  '傻逼', '操你', '草泥马', '婊子', '色情', '黄色', '赌博', '博彩', '代刷',
  '加微信', '加qq', '出售', '代练', '刷单', '诈骗', '毒品', '枪支',
  'fuck', 'shit', 'porn', 'casino',
  // v0.22：低俗、违法、广告类基础词库，可按需维护
  '约炮', '裸聊', '情色', '成人视频', '一夜情', '迷药',
  '冰毒', '大麻', '摇头丸', '枪支弹药', '办证', '发票代开',
  '兼职刷单', '日赚', '高额返利', '投资群', '博彩网址', '外围',
];

function findSensitiveWord(text, { includeImpersonation = false } = {}) {
  const value = String(text || '').toLowerCase();
  const words = includeImpersonation ? [...SENSITIVE_WORDS, ...IMPERSONATION_WORDS] : SENSITIVE_WORDS;
  return words.find((word) => {
    const target = word.toLowerCase();
    if (!target) return false;
    // 纯英文短词按词边界匹配，避免误伤 normal / administrator 等正常内容
    if (/^[a-z]+$/.test(target) && target.length <= 6) {
      return new RegExp(`(^|[^a-z])${target}([^a-z]|$)`, 'i').test(value);
    }
    return value.includes(target);
  }) || null;
}

function containsSensitive(text, options = {}) {
  return Boolean(findSensitiveWord(text, options));
}

/**
 * 强密码校验：长度 8-20，必须同时包含字母与数字，且不在弱密码库
 * @returns {string} 去除首尾空格后的密码
 */
function isStrongPassword(value) {
  const password = String(value || '');
  return (
    password.length >= PASSWORD.MIN &&
    password.length <= PASSWORD.MAX &&
    /[A-Za-z]/.test(password) &&
    /\d/.test(password)
  );
}

function validateStrongPassword(value) {
  const password = String(value || '');
  if (password.length < PASSWORD.MIN || password.length > PASSWORD.MAX) {
    throw badRequest(`密码需要 ${PASSWORD.MIN}-${PASSWORD.MAX} 位，检查一下再试试吧`);
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw badRequest('密码要同时包含字母和数字，这样更安全');
  }
  if (PASSWORD.WEAK_LIST.includes(password.toLowerCase())) {
    throw badRequest('这个密码太常见了，换一个更难猜的吧');
  }
  return password;
}

function assertNicknameCompliant(nickname) {
  if (containsSensitive(nickname, { includeImpersonation: true })) throw badRequest('昵称里包含不适合展示的词，换一个吧');
  return nickname;
}

function assertUsernameCompliant(username) {
  if (containsSensitive(username, { includeImpersonation: true })) throw badRequest('用户名里包含不适用的词，换一个吧');
  return username;
}

module.exports = {
  SENSITIVE_WORDS,
  IMPERSONATION_WORDS,
  containsSensitive,
  findSensitiveWord,
  isStrongPassword,
  validateStrongPassword,
  assertNicknameCompliant,
  assertUsernameCompliant,
};
