/**
 * 全局开关守卫：在 multer 接收文件之前拦截，避免关闭发布时产生临时文件。
 */
const settingService = require('../services/settingService');
const { forbidden } = require('../utils/http');

async function requirePublishEnabled(req, _res, next) {
  try {
    if (!(await settingService.isEnabled('publish_enabled'))) {
      throw forbidden('发布 / 上传功能暂时关闭，晚点再来试试吧');
    }
    next();
  } catch (err) {
    next(err);
  }
}

async function requireInteractionEnabled(req, _res, next) {
  try {
    if (!(await settingService.isEnabled('interaction_enabled'))) {
      throw forbidden('互动功能暂时关闭，先安静听会儿歌吧');
    }
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = { requirePublishEnabled, requireInteractionEnabled };
