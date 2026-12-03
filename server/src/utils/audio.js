/**
 * 音频元信息解析（music-metadata）。
 * 解析失败或时长为 0 时返回 null，由调用方决定是否拒绝。
 */
const mm = require('music-metadata');

async function getAudioDuration(filePath) {
  try {
    const meta = await mm.parseFile(filePath, { duration: true });
    const duration = meta?.format?.duration;
    if (!duration || !Number.isFinite(duration)) return null;
    return Math.round(duration);
  } catch {
    return null;
  }
}

module.exports = { getAudioDuration };
