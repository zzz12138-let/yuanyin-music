/**
 * 上传文件后处理（v0.11）：
 * 1) 后缀 + MIME + 魔数三重校验
 * 2) 单用户单日上传配额（音频 20 / 图片 50）
 * 3) 随机文件名 + 分目录存储
 * 4) 封面自动生成 200x200 缩略图
 */
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const sharp = require('sharp');
const env = require('../config/env');
const { UPLOAD, UPLOAD_QUOTA, THUMB } = require('./constants');
const { badRequest } = require('./http');
const { sniffAudio, sniffImage } = require('./fileGuard');
const { getAudioDuration } = require('./audio');
const uploadLogModel = require('../models/uploadLogModel');
const logger = require('./logger');

const MB = 1024 * 1024;

function safeUnlink(filePath) {
  if (!filePath) return;
  try {
    fs.unlinkSync(filePath);
  } catch {
    /* 文件可能已被移动，忽略 */
  }
}

const randomName = (ext) => `${Date.now()}_${crypto.randomBytes(12).toString('hex')}.${ext}`;

/** 上传配额检查 */
async function assertQuota(userId, type) {
  if (!userId) return;
  const limit = type === 'audio' ? UPLOAD_QUOTA.AUDIO_PER_DAY : UPLOAD_QUOTA.IMAGE_PER_DAY;
  const used = await uploadLogModel.countToday(userId, type);
  if (used >= limit) {
    const label = type === 'audio' ? '音频' : '图片';
    throw badRequest(`今天的${label}上传额度用完了（每天 ${limit} 个），明天再来吧`);
  }
}

/**
 * 处理音频上传
 * @param {Express.Multer.File} file
 * @param {number} userId
 */
async function processAudio(file, userId) {
  if (!file) return null;
  try {
    await assertQuota(userId, 'audio');
    const type = sniffAudio(file.path, file.originalname, file.mimetype);
    if (type === 'mp3' && file.size > UPLOAD.MP3_MAX_MB * MB) {
      throw badRequest(`MP3 文件不能超过 ${UPLOAD.MP3_MAX_MB}MB`);
    }
    if (type !== 'mp3' && file.size > UPLOAD.AUDIO_MAX_MB * MB) {
      throw badRequest(`无损音频不能超过 ${UPLOAD.AUDIO_MAX_MB}MB`);
    }
    const duration = await getAudioDuration(file.path);
    if (!duration) throw badRequest('音频信息读不出来，确认一下文件是否完整');
    if (duration > UPLOAD.AUDIO_MAX_DURATION_SECONDS) {
      throw badRequest(`音频时长不能超过 ${UPLOAD.AUDIO_MAX_DURATION_SECONDS / 60} 分钟`);
    }
    const filename = randomName(type);
    await fsp.mkdir(env.upload.audioDir, { recursive: true });
    await fsp.rename(file.path, path.join(env.upload.audioDir, filename));
    await uploadLogModel.record(userId, 'audio', file.size);
    return { url: `/uploads/audio/${filename}`, size: file.size, duration, ext: type };
  } catch (err) {
    safeUnlink(file.path);
    throw err;
  }
}

/**
 * 处理图片上传（封面 / 头像）
 * @param {Express.Multer.File} file
 * @param {'cover'|'avatar'} kind
 * @param {number} userId
 */
async function processImage(file, kind = 'cover', userId) {
  if (!file) return null;
  try {
    await assertQuota(userId, 'image');
    if (file.size > UPLOAD.IMAGE_MAX_MB * MB) {
      throw badRequest(`图片不能超过 ${UPLOAD.IMAGE_MAX_MB}MB`);
    }
    const type = sniffImage(file.path, file.originalname, file.mimetype);
    const filename = randomName(type);
    const dir = kind === 'avatar' ? env.upload.avatarDir : env.upload.coverDir;
    await fsp.mkdir(dir, { recursive: true });
    const target = path.join(dir, filename);
    await fsp.rename(file.path, target);

    let thumbUrl = null;
    if (kind === 'cover') {
      try {
        const base = path.basename(filename, path.extname(filename));
        const thumbName = `${base}_thumb.jpg`;
        await sharp(target)
          .resize(THUMB.SIZE, THUMB.SIZE, { fit: 'cover' })
          .jpeg({ quality: THUMB.QUALITY })
          .toFile(path.join(dir, thumbName));
        thumbUrl = `/uploads/cover/${thumbName}`;
      } catch (err) {
        logger.warn('封面缩略图生成失败，回退使用原图', err.message);
      }
    }

    await uploadLogModel.record(userId, 'image', file.size);
    return {
      url: `/uploads/${kind === 'avatar' ? 'avatar' : 'cover'}/${filename}`,
      thumbUrl,
      size: file.size,
    };
  } catch (err) {
    safeUnlink(file.path);
    throw err;
  }
}

module.exports = { processAudio, processImage, safeUnlink };
