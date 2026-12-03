/**
 * v0.22 基础敏感词统一校验与拦截记录。
 * 命中即拦截，记录供后台人工复核；不对外暴露具体词库。
 */
const db = require('../config/db');
const { badRequest } = require('../utils/http');
const { findSensitiveWord } = require('../utils/security');

let cache = { at: 0, words: [] };
async function dynamicWords() {
  if (Date.now() - cache.at < 3000) return cache.words;
  try {
    const rows = await db.query('SELECT word FROM sensitive_word');
    cache = { at: Date.now(), words: rows.map((row) => String(row.word).toLowerCase()).filter(Boolean) };
  } catch {
    cache = { at: Date.now(), words: [] };
  }
  return cache.words;
}
function invalidateSensitiveCache() {
  cache = { at: 0, words: [] };
}

async function assertSafe(text, { scene, userId = null, ip = null } = {}) {
  const raw = String(text || '');
  const lower = raw.toLowerCase();
  const word = findSensitiveWord(raw) || (await dynamicWords()).find((item) => lower.includes(item));
  if (!word) return;
  try {
    await db.execute(
      'INSERT INTO sensitive_log (user_id, scene, content, matched_word, ip) VALUES (?, ?, ?, ?, ?)',
      [userId, scene, String(text || '').slice(0, 500), word, ip ? String(ip).slice(0, 64) : null]
    );
  } catch (err) {
    // 记录失败不影响拦截本身
    console.error('[sensitive] log failed', err.message);
  }
  throw badRequest('内容包含违规信息，请调整后再发布');
}

module.exports = { assertSafe, invalidateSensitiveCache };
