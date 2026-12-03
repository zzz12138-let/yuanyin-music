/**
 * 全局错误处理与 404 兜底。
 * 所有异常统一转换为 { code, message, data }，禁止原生错误栈直接暴露给前端。
 */
const multer = require('multer');
const { AppError } = require('../utils/http');
const { HTTP_STATUS } = require('../utils/constants');
const env = require('../config/env');
const logger = require('../utils/logger');

function notFoundHandler(req, _res, next) {
  next(new AppError(HTTP_STATUS.NOT_FOUND, `接口不存在：${req.method} ${req.originalUrl}`));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  let code = HTTP_STATUS.SERVER_ERROR;
  let message = '服务器开小差了，稍后再试试吧';
  let details;

  if (err instanceof AppError) {
    code = err.code;
    message = err.message;
    details = err.details;
  } else if (err instanceof multer.MulterError) {
    code = HTTP_STATUS.BAD_REQUEST;
    if (err.code === 'LIMIT_FILE_SIZE') message = '文件超过大小限制';
    else if (err.code === 'LIMIT_UNEXPECTED_FILE') message = '上传字段不太对，检查一下再试试吧';
    else message = '上传出了点小问题，确认文件格式和大小符合要求哦';
    details = err.code;
  } else if (err && err.code === 'ER_DUP_ENTRY') {
    code = HTTP_STATUS.BAD_REQUEST;
    message = '这条内容已经存在了，不用重复提交';
  } else if (err && err.code === 'ER_ROW_IS_REFERENCED_2') {
    code = HTTP_STATUS.BAD_REQUEST;
    message = '存在关联数据，暂时无法删除';
  } else if (err && err.type === 'entity.parse.failed') {
    code = HTTP_STATUS.BAD_REQUEST;
    message = '请求数据格式不合法';
  } else if (err && err.message === '音频仅支持 MP3 / WAV / FLAC 格式') {
    code = HTTP_STATUS.BAD_REQUEST;
    message = err.message;
  } else if (err && err.message === '图片仅支持 JPG / PNG 格式') {
    code = HTTP_STATUS.BAD_REQUEST;
    message = err.message;
  } else if (err && err.message === '不支持的上传字段') {
    code = HTTP_STATUS.BAD_REQUEST;
    message = err.message;
  }

  if (code >= 500 && code !== 503) {
    logger.error(`${req.method} ${req.originalUrl} 处理失败`, err);
  }

  if (res.headersSent) return;

  if (err.retryAfter) res.set('Retry-After', String(err.retryAfter));

  const exposeDetails = env.debug && env.nodeEnv !== 'production';
  res.status(code).json({
    code,
    message,
    data: exposeDetails ? { detail: details || err.message } : null,
  });
}

module.exports = { errorHandler, notFoundHandler };
