/**
 * 根据数据库中的 /uploads/xxx 地址删除本地文件。
 * 仅允许删除 uploads 根目录内的文件，防止路径穿越。
 */
const fs = require('fs');
const path = require('path');
const env = require('../config/env');
const logger = require('./logger');

function removeUploadByUrl(url) {
  if (!url || typeof url !== 'string' || !url.startsWith('/uploads/')) return;
  const relative = url.replace(/^\/uploads\//, '');
  const target = path.resolve(env.upload.root, relative);
  if (!target.startsWith(path.resolve(env.upload.root) + path.sep)) return;
  fs.unlink(target, (err) => {
    if (err && err.code !== 'ENOENT') logger.warn(`删除文件失败: ${url}`, err.message);
  });
}

module.exports = { removeUploadByUrl };
