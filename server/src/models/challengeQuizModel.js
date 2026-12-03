/** v0.27 主题挑战专属答题数据层。 */
const db = require('../config/db');

function parseJson(value, fallback) {
  if (value === undefined || value === null) return fallback;
  if (Array.isArray(value) || typeof value === 'object') return value;
  try { return JSON.parse(value); } catch { return fallback; }
}

function normalize(row) {
  if (!row) return null;
  return { ...row, options: parseJson(row.options, []) };
}

async function listByChallenge(challengeId) {
  const rows = await db.query('SELECT * FROM challenge_quiz WHERE challenge_id = ? ORDER BY id ASC', [challengeId]);
  return rows.map(normalize);
}

async function countByChallenge(challengeId) {
  const rows = await db.query('SELECT COUNT(*) AS total FROM challenge_quiz WHERE challenge_id = ?', [challengeId]);
  return Number(rows[0].total);
}

async function findById(id) {
  const rows = await db.query('SELECT * FROM challenge_quiz WHERE id = ? LIMIT 1', [id]);
  return normalize(rows[0]);
}

async function create(data) {
  const result = await db.execute(
    `INSERT INTO challenge_quiz (challenge_id, source_demo_id, audio_url, question, options, correct_index)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [data.challengeId, data.sourceDemoId || null, data.audioUrl, data.question, JSON.stringify(data.options), data.correctIndex]
  );
  return findById(result.insertId);
}

async function remove(id) {
  await db.execute('DELETE FROM challenge_quiz WHERE id = ?', [id]);
}

async function recordAttempt({ quizId, challengeId, userId, selectedIndex, correct }) {
  const result = await db.execute(
    'INSERT INTO challenge_quiz_attempt (quiz_id, challenge_id, user_id, selected_index, is_correct) VALUES (?, ?, ?, ?, ?)',
    [quizId, challengeId, userId, selectedIndex, correct ? 1 : 0]
  );
  return result.insertId;
}

async function personalBest(challengeId, userId) {
  const totalRows = await db.query('SELECT COUNT(*) AS total FROM challenge_quiz WHERE challenge_id = ?', [challengeId]);
  const bestRows = await db.query(
    `SELECT COUNT(DISTINCT quiz_id) AS best FROM challenge_quiz_attempt
     WHERE challenge_id = ? AND user_id = ? AND is_correct = 1`,
    [challengeId, userId]
  );
  const attemptedRows = await db.query(
    'SELECT COUNT(DISTINCT quiz_id) AS attempted FROM challenge_quiz_attempt WHERE challenge_id = ? AND user_id = ?',
    [challengeId, userId]
  );
  return {
    bestCorrect: Number(bestRows[0].best || 0),
    attempted: Number(attemptedRows[0].attempted || 0),
    total: Number(totalRows[0].total || 0),
  };
}

async function stats(challengeId) {
  const rows = await db.query(
    `SELECT COUNT(*) AS total, COALESCE(SUM(is_correct = 1), 0) AS correct,
       COUNT(DISTINCT user_id) AS users FROM challenge_quiz_attempt WHERE challenge_id = ?`,
    [challengeId]
  );
  return {
    attempts: Number(rows[0].total || 0),
    correct: Number(rows[0].correct || 0),
    users: Number(rows[0].users || 0),
  };
}

async function cleanup(days = 30) {
  const result = await db.execute(
    `DELETE FROM challenge_quiz_attempt WHERE created_at < DATE_SUB(NOW(), INTERVAL ${Number(days)} DAY)`
  );
  return Number(result.affectedRows || 0);
}

module.exports = { listByChallenge, countByChallenge, findById, create, remove, recordAttempt, personalBest, stats, cleanup };
