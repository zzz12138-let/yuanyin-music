/** v0.27 创作者自定义答题数据层。 */
const db = require('../config/db');

function parseJson(value, fallback) {
  if (value === undefined || value === null) return fallback;
  if (Array.isArray(value) || typeof value === 'object') return value;
  try { return JSON.parse(value); } catch { return fallback; }
}

function normalize(row) {
  if (!row) return null;
  return {
    ...row,
    options: parseJson(row.options, []),
    correct_index: Number(row.correct_index),
  };
}

async function listByDemo(demoId) {
  const rows = await db.query(
    `SELECT q.*, d.audio_url, d.current_version,
       (SELECT dv.audio_url FROM demo_versions dv WHERE dv.demo_id = d.demo_id AND dv.version_no = d.current_version AND dv.is_deleted = 0 LIMIT 1) AS current_audio_url,
       (SELECT dv.duration_sec FROM demo_versions dv WHERE dv.demo_id = d.demo_id AND dv.version_no = d.current_version AND dv.is_deleted = 0 LIMIT 1) AS current_duration
     FROM creator_quiz q JOIN music_demo d ON d.demo_id = q.demo_id
     WHERE q.demo_id = ? AND d.is_deleted = 0 ORDER BY q.id ASC`,
    [demoId]
  );
  return rows.map(normalize);
}

async function findById(id) {
  const rows = await db.query('SELECT * FROM creator_quiz WHERE id = ? LIMIT 1', [id]);
  return normalize(rows[0]);
}

async function findOwnedQuiz(quizId, userId) {
  const rows = await db.query(
    'SELECT q.* FROM creator_quiz q JOIN music_demo d ON d.demo_id = q.demo_id WHERE q.id = ? AND d.user_id = ? AND d.is_deleted = 0 LIMIT 1',
    [quizId, userId]
  );
  return normalize(rows[0]);
}

async function countByDemo(demoId) {
  const rows = await db.query('SELECT COUNT(*) AS total FROM creator_quiz WHERE demo_id = ?', [demoId]);
  return Number(rows[0].total);
}

async function create({ demoId, creatorId, question, options, correctIndex }) {
  const result = await db.execute(
    'INSERT INTO creator_quiz (demo_id, creator_id, question, options, correct_index) VALUES (?, ?, ?, ?, ?)',
    [demoId, creatorId, question, JSON.stringify(options), correctIndex]
  );
  return findById(result.insertId);
}

async function update(id, fields) {
  const sets = [];
  const params = [];
  if (fields.question !== undefined) { sets.push('question = ?'); params.push(fields.question); }
  if (fields.options !== undefined) { sets.push('options = ?'); params.push(JSON.stringify(fields.options)); }
  if (fields.correctIndex !== undefined) { sets.push('correct_index = ?'); params.push(fields.correctIndex); }
  if (!sets.length) return findById(id);
  params.push(id);
  await db.execute(`UPDATE creator_quiz SET ${sets.join(', ')}, updated_at = NOW() WHERE id = ?`, params);
  return findById(id);
}

async function remove(id) {
  await db.execute('DELETE FROM creator_quiz WHERE id = ?', [id]);
}

async function recordAttempt({ quizId, demoId, userId, selectedIndex, correct }) {
  const result = await db.execute(
    'INSERT INTO creator_quiz_attempt (quiz_id, demo_id, user_id, selected_index, is_correct) VALUES (?, ?, ?, ?, ?)',
    [quizId, demoId, userId, selectedIndex, correct ? 1 : 0]
  );
  return result.insertId;
}

async function stats(demoId) {
  const rows = await db.query(
    `SELECT COUNT(*) AS total, COALESCE(SUM(is_correct = 1), 0) AS correct
     FROM creator_quiz_attempt WHERE demo_id = ?`,
    [demoId]
  );
  const total = Number(rows[0].total);
  const correct = Number(rows[0].correct);
  return { total, correct, rate: total ? Math.round((correct / total) * 100) : 0 };
}

async function cleanup(days = 30) {
  const result = await db.execute(
    `DELETE FROM creator_quiz_attempt WHERE created_at < DATE_SUB(NOW(), INTERVAL ${Number(days)} DAY)`
  );
  return Number(result.affectedRows || 0);
}

module.exports = { listByDemo, findById, findOwnedQuiz, countByDemo, create, update, remove, recordAttempt, stats, cleanup };
