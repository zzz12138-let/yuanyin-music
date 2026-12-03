/**
 * multer 上传中间件。
 * 先落到 uploads/.tmp 的随机临时文件，业务层校验通过后再移动到正式目录。
 */
const fs = require('fs');
const multer = require('multer');
const crypto = require('crypto');
const path = require('path');
const env = require('../config/env');
const { UPLOAD } = require('../utils/constants');

// 确保临时目录存在
fs.mkdirSync(env.upload.tmpDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, env.upload.tmpDir),
  filename: (_req, _file, cb) => cb(null, crypto.randomBytes(20).toString('hex')),
});

/** 预筛选：只做后缀和 MIME 的初步过滤，最终以魔数为准 */
function fileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').slice(1).toLowerCase();
  if (file.fieldname === 'audio') {
    if (UPLOAD.AUDIO_EXTS.includes(ext) && UPLOAD.AUDIO_MIME.includes(file.mimetype)) return cb(null, true);
    return cb(new Error('音频仅支持 MP3 / WAV / FLAC 格式'));
  }
  if (file.fieldname === 'cover' || file.fieldname === 'avatar') {
    const okExt = ext === 'jpg' || ext === 'jpeg' || ext === 'png';
    if (okExt && UPLOAD.IMAGE_MIME.includes(file.mimetype)) return cb(null, true);
    return cb(new Error('图片仅支持 JPG / PNG 格式'));
  }
  return cb(new Error('不支持的上传字段'));
}

const uploader = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: UPLOAD.AUDIO_MAX_MB * 1024 * 1024,
    files: 3,
  },
});

const uploadDemoFiles = uploader.fields([
  { name: 'audio', maxCount: 1 },
  { name: 'cover', maxCount: 1 },
]);

const uploadAvatar = uploader.single('avatar');
const uploadAudio = uploader.single('audio');

/**
 * 响应结束后清理本次上传的临时文件。
 * 成功时文件已被移动到正式目录，unlink 为 no-op；校验失败时删除残留。
 */
function cleanupUploadTemp(req, res, next) {
  res.on('finish', () => {
    const files = [];
    if (req.file) files.push(req.file);
    if (req.files && typeof req.files === 'object') {
      for (const value of Object.values(req.files)) {
        if (Array.isArray(value)) files.push(...value);
      }
    }
    for (const file of files) {
      if (!file?.path) continue;
      try {
        fs.unlinkSync(file.path);
      } catch {
        /* 已移动或已删除 */
      }
    }
  });
  next();
}

module.exports = { uploadDemoFiles, uploadAvatar, uploadAudio, cleanupUploadTemp };
