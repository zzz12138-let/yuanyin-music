/**
 * 媒体资源访问：/api/media/audio|cover|avatar/...
 * 只认签名，不依赖请求头，因此 <audio> / <img> 可直接使用。
 * 签名由已鉴权的业务接口下发，过期后需重新获取。
 */
const express = require('express');
const fs = require('fs');
const path = require('path');
const env = require('../config/env');
const { verifyMedia } = require('../utils/mediaSign');
const { AppError } = require('../utils/http');
const { HTTP_STATUS } = require('../utils/constants');

const router = express.Router();

const SAFE_REL = /^\/(audio|cover|avatar)\/[A-Za-z0-9._-]+$/;

router.get('*', (req, res, next) => {
  try {
    const rel = req.path;
    if (!SAFE_REL.test(rel)) throw new AppError(HTTP_STATUS.NOT_FOUND, '媒体资源不存在');
    if (!verifyMedia(rel, req.query.exp, req.query.sig)) {
      throw new AppError(HTTP_STATUS.FORBIDDEN, '媒体链接无效或已过期，请刷新页面后重试');
    }

    const root = path.resolve(env.upload.root);
    const target = path.resolve(root, '.' + rel);
    if (!target.startsWith(root + path.sep)) throw new AppError(HTTP_STATUS.FORBIDDEN, '非法资源路径');

    fs.stat(target, (err, stat) => {
      if (err || !stat.isFile()) return next(new AppError(HTTP_STATUS.NOT_FOUND, '媒体资源不存在'));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; media-src 'self'");
      res.setHeader('Cache-Control', 'private, max-age=3600');
      if (req.query.download === '1') {
        res.setHeader('Content-Disposition', `attachment; filename="${path.basename(target)}"`);
      }
      res.sendFile(target);
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
