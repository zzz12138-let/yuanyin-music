/**
 * 内存限流计数器（单机部署够用）。
 * 用于登录、注册、发送验证码等敏感接口的 IP 维度限流。
 */
const { RATE_LIMIT } = require('./constants');

const buckets = new Map();

/**
 * @returns {{allowed:boolean, remaining:number, retryAfterSeconds:number}}
 */
function hit(key, max = RATE_LIMIT.MAX_REQUESTS, windowMs = RATE_LIMIT.WINDOW_MS) {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: max - 1, retryAfterSeconds: Math.ceil(windowMs / 1000) };
  }
  bucket.count += 1;
  if (bucket.count > max) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }
  return { allowed: true, remaining: max - bucket.count, retryAfterSeconds: Math.ceil((bucket.resetAt - now) / 1000) };
}

/** 手动清除（登录成功后清除登录失败计数等场景） */
function reset(key) {
  buckets.delete(key);
}

/** 管理后台应急：清空全部内存限流与短信冷却计数 */
function resetAll() {
  const count = buckets.size + smsCooldown.size;
  buckets.clear();
  smsCooldown.clear();
  return count;
}

// 每 10 分钟清理过期桶，避免内存无限增长
const timer = setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}, 10 * 60 * 1000);
timer.unref();

/** 短信验证码：同一手机号 60 秒内不可重复发送 */
const smsCooldown = new Map();
function canSendSms(phone) {
  const last = smsCooldown.get(phone);
  if (!last) return { allowed: true, retryAfterSeconds: 0 };
  const wait = Math.ceil((last + 60 * 1000 - Date.now()) / 1000);
  return { allowed: wait <= 0, retryAfterSeconds: Math.max(0, wait) };
}
function markSmsSent(phone) {
  smsCooldown.set(phone, Date.now());
}

module.exports = { hit, reset, resetAll, canSendSms, markSmsSent };
