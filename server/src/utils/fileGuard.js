/**
 * 文件安全校验：后缀名 + MIME + 文件头魔数三重校验。
 * 魔数是最终裁判，防止改扩展名/伪造 Content-Type 上传脚本。
 */
const fs = require('fs');
const { badRequest } = require('./http');

const AUDIO_SIGNATURES = {
  mp3: [
    (buf) => buf.slice(0, 3).toString('ascii') === 'ID3',
    (buf) => buf.length > 1 && buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0,
  ],
  wav: [(buf) => buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WAVE'],
  flac: [(buf) => buf.slice(0, 4).toString('ascii') === 'fLaC'],
};

const IMAGE_SIGNATURES = {
  jpg: [(buf) => buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff],
  png: [(buf) => buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))],
};

/** 根据原始文件名取小写扩展名 */
function extOf(filename) {
  const idx = String(filename || '').lastIndexOf('.');
  return idx === -1 ? '' : String(filename).slice(idx + 1).toLowerCase();
}

/**
 * 识别音频真实类型
 * @returns {'mp3'|'wav'|'flac'|null}
 */
function sniffAudio(filePath, originalName, mimetype) {
  const ext = extOf(originalName);
  if (!['mp3', 'wav', 'flac'].includes(ext)) {
    throw badRequest('音频仅支持 MP3 / WAV / FLAC 格式');
  }
  if (mimetype && !['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/wave', 'audio/flac', 'audio/x-flac', 'application/octet-stream'].includes(mimetype)) {
    throw badRequest('音频文件类型不合法');
  }
  const fd = fs.openSync(filePath, 'r');
  const header = Buffer.alloc(12);
  try {
    fs.readSync(fd, header, 0, 12, 0);
  } finally {
    fs.closeSync(fd);
  }
  for (const [type, checks] of Object.entries(AUDIO_SIGNATURES)) {
    if (checks.some((fn) => fn(header))) return type;
  }
  throw badRequest('音频文件内容不合法，可能已损坏或被伪装');
}

/**
 * 识别图片真实类型
 * @returns {'jpg'|'png'}
 */
function sniffImage(filePath, originalName, mimetype) {
  const ext = extOf(originalName);
  if (!['jpg', 'jpeg', 'png'].includes(ext)) {
    throw badRequest('图片仅支持 JPG / PNG 格式');
  }
  if (mimetype && !['image/jpeg', 'image/png', 'application/octet-stream'].includes(mimetype)) {
    throw badRequest('图片文件类型不合法');
  }
  const fd = fs.openSync(filePath, 'r');
  const header = Buffer.alloc(12);
  try {
    fs.readSync(fd, header, 0, 12, 0);
  } finally {
    fs.closeSync(fd);
  }
  for (const [type, checks] of Object.entries(IMAGE_SIGNATURES)) {
    if (checks.some((fn) => fn(header))) {
      // PNG 真实为 png；JPEG 统一落为 jpg
      return type === 'png' ? 'png' : 'jpg';
    }
  }
  throw badRequest('图片文件内容不合法，可能已损坏或被伪装');
}

module.exports = { extOf, sniffAudio, sniffImage };
