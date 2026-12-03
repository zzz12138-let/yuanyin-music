/**
 * 访问日志：路径、方法、状态、耗时、IP、用户 ID。
 * 访问日志与错误日志分文件写入。
 */
const logger = require('../utils/logger');
const env = require('../config/env');

function requestLogger(req, res, next) {
  const start = Date.now();
  res.on('finish', () => {
    const cost = Date.now() - start;
    const line = `${req.method} ${req.originalUrl} -> ${res.statusCode} (${cost}ms) ip=${req.ip || '-'} user=${req.user?.user_id || '-'}`;

    logger.access(line);
    if (res.statusCode >= 500) logger.error(line);
    else if (res.statusCode >= 400) logger.warn(line);

    if (env.debug) {
      const payload = { params: req.params, query: req.query, body: req.body };
      logger.debug('请求参数', logger.mask(payload));
    }
  });
  next();
}

module.exports = { requestLogger };
