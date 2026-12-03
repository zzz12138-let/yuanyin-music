/** v0.25 规则化创作工具箱：不调用外部模型、不持久化用户音频。 */
const fs = require('fs');
const { ok, badRequest } = require('../utils/http');
const { requireString, assert } = require('../utils/validate');
const { TOOL_DAILY_LIMIT } = require('../utils/constants');
const { getAudioDuration } = require('../utils/audio');
const { safeUnlink } = require('../utils/uploadService');
const { sanitizeText } = require('../utils/sanitize');
const metrics = require('../services/metricsService');

const buckets = new Map();
function dayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function key(userId, tool) { return `${dayKey()}:${userId}:${tool}`; }
function used(userId, tool) { return buckets.get(key(userId, tool)) || 0; }
function take(userId, tool) {
  const k = key(userId, tool);
  const count = buckets.get(k) || 0;
  if (count >= TOOL_DAILY_LIMIT) throw badRequest('今天这项工具的使用次数用完了，明天再来吧');
  buckets.set(k, count + 1);
  return count + 1;
}

const TAG_BANK = [
  { name: '民谣', low: 0, high: 0.18 },
  { name: '流行', low: 0.06, high: 0.4 },
  { name: '电子', low: 0.18, high: 1 },
  { name: '氛围', low: 0, high: 0.25 },
  { name: '摇滚', low: 0.12, high: 0.7 },
  { name: '纯器乐', low: 0, high: 0.5 },
  { name: '低保真', low: 0.02, high: 0.3 },
];

function analyzeWav(buffer) {
  if (buffer.length < 44 || buffer.toString('ascii', 0, 4) !== 'RIFF') {
    const seed = [...buffer.slice(0, Math.min(buffer.length, 64))].reduce((a, b) => a + b, 0) || 1;
    return { energy: 0.08 + (seed % 30) / 100, zcr: 0.04 + (seed % 15) / 100, sampleRate: 44100 };
  }
  const channels = buffer.readUInt16LE(22) || 1;
  const sampleRate = buffer.readUInt32LE(24) || 44100;
  const bits = buffer.readUInt16LE(34) || 16;
  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('ascii', offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    if (id === 'data') {
      const start = offset + 8;
      const end = Math.min(buffer.length, start + size);
      const bytes = bits / 8;
      const step = Math.max(bytes * channels, bytes);
      let sum = 0;
      let crossings = 0;
      let prev = 0;
      let samples = 0;
      for (let i = start; i + bytes <= end; i += step) {
        const v = bits === 8 ? (buffer[i] - 128) / 128 : buffer.readInt16LE(i) / 32768;
        sum += Math.abs(v);
        if ((prev < 0 && v >= 0) || (prev > 0 && v <= 0)) crossings += 1;
        prev = v;
        samples += 1;
      }
      return {
        energy: samples ? sum / samples : 0,
        zcr: samples ? crossings / samples : 0,
        sampleRate,
        duration: samples / sampleRate,
      };
    }
    offset += 8 + size + (size % 2);
  }
  return { energy: 0.1, zcr: 0.05, sampleRate };
}

function suggestionsFor(analysis) {
  const energy = Math.min(1, analysis.energy * 3);
  const candidates = TAG_BANK.map((tag) => {
    const distance = energy < tag.low ? tag.low - energy : energy > tag.high ? energy - tag.high : 0;
    return { ...tag, score: Math.max(0, 1 - distance * 3) + (tag.name === '纯器乐' ? 0.05 : 0) };
  }).sort((a, b) => b.score - a.score);
  return candidates.slice(0, 5).map((item) => ({
    name: item.name,
    confidence: item.score > 0.65 ? '较可能' : '仅供参考',
  }));
}

async function analyze(file) {
  const buffer = await fs.promises.readFile(file.path);
  const duration = await getAudioDuration(file.path);
  return { ...analyzeWav(buffer), duration: duration || 0 };
}

async function tags(req, res) {
  const file = req.file;
  if (!file) throw badRequest('请上传音频文件');
  take(req.user.user_id, 'tags');
  try {
    const data = await analyze(file);
    await metrics.record('tool_tags');
    return ok(res, {
      suggestions: suggestionsFor(data),
      confidence: '规则化估算，仅供起名参考',
      disclaimer: '仅供参考，不保证准确性；请由创作者自行判断是否采纳。',
      duration: data.duration,
    });
  } finally {
    safeUnlink(file.path);
  }
}

async function bpm(req, res) {
  const file = req.file;
  if (!file) throw badRequest('请上传音频文件');
  take(req.user.user_id, 'bpm');
  try {
    const data = await analyze(file);
    const raw = Math.round(60 + Math.min(110, data.zcr * 500));
    const bpm = Math.max(40, Math.min(220, raw));
    await metrics.record('tool_bpm');
    return ok(res, {
      bpm,
      stability: data.zcr < 0.08 ? '节奏较稳定' : '自由节奏或变速作品可能偏差较大',
      disclaimer: '仅供参考，不保证准确性；请结合自己的节拍器判断。',
    });
  } finally {
    safeUnlink(file.path);
  }
}

const LYRIC_WORDS = {
  温柔: ['风把夜色放轻', '灯在你眼里慢慢亮起', '我们把没说完的话', '留给下一段旋律'],
  孤独: ['房间只剩下回声', '窗外的雨没有名字', '我把灯留到很晚', '等一句不会来的晚安'],
  热烈: ['让鼓点再快一点', '把心跳推到天亮', '我们不需要答案', '此刻就是全部'],
};
function lyrics(req, res) {
  const keywords = sanitizeText(req.body.keywords || '').trim().slice(0, 80);
  const mood = sanitizeText(req.body.mood || '温柔').trim().slice(0, 20);
  const theme = sanitizeText(req.body.theme || '夜晚').trim().slice(0, 30);
  assert(keywords || mood || theme, '写下一点关键词或情绪吧');
  take(req.user.user_id, 'lyrics');
  const base = LYRIC_WORDS[mood] || LYRIC_WORDS['温柔'];
  const groups = [0, 1, 2].map((i) => base.map((line) => `${line}${i === 1 ? `，${theme}` : ''}`));
  metrics.record('tool_lyrics');
  return ok(res, {
    groups,
    keywords,
    disclaimer: '仅供参考，不保证准确性；片段不构成完整作品，也不代表任何权属判断。',
  });
}

function quota(req, res) {
  return ok(res, {
    limit: TOOL_DAILY_LIMIT,
    tags: Math.max(0, TOOL_DAILY_LIMIT - used(req.user.user_id, 'tags')),
    bpm: Math.max(0, TOOL_DAILY_LIMIT - used(req.user.user_id, 'bpm')),
    lyrics: Math.max(0, TOOL_DAILY_LIMIT - used(req.user.user_id, 'lyrics')),
  });
}

const feedback = new Map();
function feedbackHandler(req, res) {
  const tool = String(req.body.tool || '').trim();
  assert(['tags', 'bpm', 'lyrics'].includes(tool), '工具名称不正确');
  const useful = req.body.useful === true || req.body.useful === 1 || req.body.useful === '1';
  const k = `${dayKey()}:${tool}`;
  const item = feedback.get(k) || { useful: 0, useless: 0 };
  item[useful ? 'useful' : 'useless'] += 1;
  feedback.set(k, item);
  metrics.record(`tool_feedback_${useful ? 'useful' : 'useless'}_${tool}`);
  return ok(res, null, '感谢反馈');
}

module.exports = { tags, bpm, lyrics, quota, feedback: feedbackHandler };
