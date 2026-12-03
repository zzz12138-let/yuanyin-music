/**
 * IP 维度限流中间件（内存计数）。
 */
const store = require('../utils/rateLimitStore');
const { RATE_LIMIT, HTTP_STATUS } = require('../utils/constants');
const { AppError } = require('../utils/http');

function rateLimit({ max = RATE_LIMIT.MAX_REQUESTS, windowMs = RATE_LIMIT.WINDOW_MS, prefix = 'global' } = {}) {
  return (req, _res, next) => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const result = store.hit(`${prefix}:${ip}`, max, windowMs);
    if (!result.allowed) {
      const err = new AppError(HTTP_STATUS.TOO_MANY_REQUESTS, `请求过于频繁，请 ${result.retryAfterSeconds} 秒后再试`);
      err.retryAfter = result.retryAfterSeconds;
      return next(err);
    }
    next();
  };
}

module.exports = { rateLimit };
