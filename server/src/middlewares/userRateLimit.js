/**
 * 登录用户全接口基础限流：1 分钟 60 次。
 * 放在 requireAuth 之后，按 user_id 计数。
 */
const store = require('../utils/rateLimitStore');
const { USER_API_RATE, HTTP_STATUS } = require('../utils/constants');
const { AppError } = require('../utils/http');

function userRateLimit(req, _res, next) {
  const userId = req.user?.user_id;
  if (!userId) return next();
  const result = store.hit(`api:user:${userId}`, USER_API_RATE.MAX, USER_API_RATE.WINDOW_MS);
  if (!result.allowed) {
    const err = new AppError(
      HTTP_STATUS.TOO_MANY_REQUESTS,
      `操作有点频繁，休息 ${result.retryAfterSeconds} 秒再试试吧`
    );
    err.retryAfter = result.retryAfterSeconds;
    return next(err);
  }
  next();
}

/**
 * v0.22 发布类动作统一用户级限流：1 分钟最多 10 次。
 * 作品、评论、帖子、私信、招募共用同一计数桶。
 */
function publishRateLimit(req, res, next) {
  const userId = req.user?.user_id;
  if (!userId) return next();
  const result = store.hit(`publish:user:${userId}`, 10, 60 * 1000);
  if (!result.allowed) {
    const err = new AppError(HTTP_STATUS.TOO_MANY_REQUESTS, '发布得有点快，休息一下再继续吧');
    err.retryAfter = result.retryAfterSeconds;
    return next(err);
  }
  next();
}

module.exports = { userRateLimit, publishRateLimit };
