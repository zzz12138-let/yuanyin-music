/** v0.25 收藏备注（仅本人可见）。 */
const db = require('../config/db');

async function upsert(userId, demoId, content) {
  await db.execute(
    `INSERT INTO collection_notes (user_id, demo_id, content, detached_at) VALUES (?, ?, ?, NULL)
     ON DUPLICATE KEY UPDATE content = VALUES(content), detached_at = NULL, updated_at = NOW()`,
    [userId, demoId, content]
  );
}

async function list(userId, keyword = '') {
  const params = [userId];
  let where = '';
  if (keyword) {
    where = 'AND n.content LIKE ?';
    params.push(`%${keyword}%`);
  }
  return db.query(
    `SELECT n.id, n.user_id, n.demo_id, n.content, n.detached_at, n.updated_at,
            d.title, d.cover_url, d.audio_url, d.duration, d.is_deleted, d.is_public, d.is_blocked,
            (SELECT COUNT(*) FROM user_collect uc WHERE uc.user_id = n.user_id AND uc.demo_id = n.demo_id) AS collected
     FROM collection_notes n JOIN music_demo d ON d.demo_id = n.demo_id
     WHERE n.user_id = ? ${where}
     ORDER BY n.updated_at DESC`,
    params
  );
}

async function get(userId, demoId) {
  const rows = await db.query('SELECT * FROM collection_notes WHERE user_id = ? AND demo_id = ? LIMIT 1', [userId, demoId]);
  return rows[0] || null;
}

async function remove(userId, demoId) {
  await db.execute('DELETE FROM collection_notes WHERE user_id = ? AND demo_id = ?', [userId, demoId]);
}

async function detach(userId, demoId) {
  await db.execute('UPDATE collection_notes SET detached_at = NOW() WHERE user_id = ? AND demo_id = ?', [userId, demoId]);
}

async function attach(userId, demoId) {
  await db.execute('UPDATE collection_notes SET detached_at = NULL WHERE user_id = ? AND demo_id = ?', [userId, demoId]);
}

async function cleanup(days) {
  const result = await db.execute(
    `DELETE FROM collection_notes WHERE detached_at IS NOT NULL AND detached_at < DATE_SUB(NOW(), INTERVAL ${Number(days)} DAY)`
  );
  return Number(result.affectedRows || 0);
}

module.exports = { upsert, list, get, remove, detach, attach, cleanup };
