/**
 * 统一响应结构 { code, message, data } 与业务错误类型。
 */
const { HTTP_STATUS } = require('./constants');

class AppError extends Error {
  /**
   * @param {number} code 业务/HTTP 状态码
   * @param {string} message 面向用户的提示
   * @param {any} [details] 调试信息（仅 DEBUG 模式返回）
   */
  constructor(code, message, details) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.details = details;
    this.isOperational = true;
  }
}

const badRequest = (message = '信息填写有误，检查一下再试试吧') => new AppError(HTTP_STATUS.BAD_REQUEST, message);
const unauthorized = (message = '登录状态失效了，重新登录一下吧') => new AppError(HTTP_STATUS.UNAUTHORIZED, message);
const forbidden = (message = '你暂时没有权限访问这个内容') => new AppError(HTTP_STATUS.FORBIDDEN, message);
const notFound = (message = '资源不存在') => new AppError(HTTP_STATUS.NOT_FOUND, message);
const conflict = (message = '这个操作和当前状态冲突了') => new AppError(HTTP_STATUS.CONFLICT, message);
const serviceUnavailable = (message = '服务暂时不可用，稍后再试试吧') => new AppError(HTTP_STATUS.SERVICE_UNAVAILABLE, message);

/** 成功响应 */
function ok(res, data = null, message = 'success') {
  return res.status(HTTP_STATUS.OK).json({ code: HTTP_STATUS.OK, message, data });
}

module.exports = { AppError, badRequest, unauthorized, forbidden, notFound, conflict, serviceUnavailable, ok };
