/**
 * 社群/招募帖子配图上传：最多 9 张 JPG/PNG，先落临时目录，业务层做魔数校验。
 */
const fs = require('fs');
const multer = require('multer');
const crypto = require('crypto');
const path = require('path');
const env = require('../config/env');
const { UPLOAD } = require('../utils/constants');

fs.mkdirSync(env.upload.tmpDir, { recursive: true });

const uploader = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, env.upload.tmpDir),
    filename: (_req, _file, cb) => cb(null, crypto.randomBytes(20).toString('hex')),
  }),
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').slice(1).toLowerCase();
    if ((ext === 'jpg' || ext === 'jpeg' || ext === 'png') && UPLOAD.IMAGE_MIME.includes(file.mimetype)) {
      return cb(null, true);
    }
    return cb(new Error('配图仅支持 JPG / PNG 格式'));
  },
  limits: { fileSize: UPLOAD.IMAGE_MAX_MB * 1024 * 1024, files: 9 },
});

const uploadPostImages = uploader.array('images', 9);

module.exports = { uploadPostImages };
