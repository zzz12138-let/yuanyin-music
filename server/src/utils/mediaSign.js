/**
 * 本地媒体资源签名。
 * 音频 / 封面 / 头像不再通过静态目录裸奔，统一由 /api/media/* 校验签名后返回，
 * 防止盗链与无权限直连。签名中不包含用户隐私信息，仅绑定资源路径与过期时间。
 */
const crypto = require('crypto');
const env = require('../config/env');

const DEFAULT_TTL = 6 * 60 * 60; // 6 小时，覆盖一次正常浏览 / 播放会话

function sign(rel, exp) {
  return crypto.createHmac('sha256', env.jwt.secret).update(`${rel}:${exp}`).digest('hex').slice(0, 32);
}

/**
 * 将数据库中的 /uploads/xxx 转为带签名的访问地址。
 * 非 /uploads 开头的地址原样返回。
 */
function signMediaUrl(pathname, ttl = DEFAULT_TTL) {
  if (!pathname || typeof pathname !== 'string' || !pathname.startsWith('/uploads/')) return pathname || null;
  const rel = pathname.slice('/uploads'.length);
  const exp = Math.floor(Date.now() / 1000) + ttl;
  return `/api/media${rel}?exp=${exp}&sig=${sign(rel, exp)}`;
}

/** 校验媒体访问签名 */
function verifyMedia(rel, exp, sig) {
  const expNum = Number(exp);
  if (!Number.isInteger(expNum) || expNum < Math.floor(Date.now() / 1000)) return false;
  const expected = sign(rel, expNum);
  const provided = String(sig || '');
  if (provided.length !== expected.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(provided));
  } catch {
    return false;
  }
}

module.exports = { signMediaUrl, verifyMedia };
