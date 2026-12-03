/**
 * 请求体文本净化（JSON / urlencoded）。
 * 密码、验证码、令牌等敏感字段保持原样，避免改变凭据。
 */
const { sanitizeText } = require('../utils/sanitize');

const SKIP_KEYS = new Set([
  'password',
  'confirmpassword',
  'oldpassword',
  'newpassword',
  'code',
  'token',
  'sharekey',
]);

function walk(value, key) {
  if (typeof value === 'string') {
    return SKIP_KEYS.has(String(key).toLowerCase()) ? value : sanitizeText(value);
  }
  if (Array.isArray(value)) return value.map((item) => walk(item, key));
  if (value && typeof value === 'object' && !Buffer.isBuffer(value)) {
    for (const childKey of Object.keys(value)) {
      value[childKey] = walk(value[childKey], childKey);
    }
    return value;
  }
  return value;
}

function sanitizeBody(req, _res, next) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    walk(req.body, '');
  }
  next();
}

module.exports = { sanitizeBody };
