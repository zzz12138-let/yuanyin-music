/** v0.25 作品创作手记。 */
const db = require('../config/db');
async function find(demoId) {
  const rows = await db.query('SELECT * FROM demo_journals WHERE demo_id = ? LIMIT 1', [demoId]);
  return rows[0] || null;
}
async function upsert(demoId, content, images) {
  await db.execute(
    `INSERT INTO demo_journals (demo_id, content, images) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE content = VALUES(content), images = VALUES(images), updated_at = NOW()`,
    [demoId, content, images]
  );
}
async function remove(demoId) { await db.execute('DELETE FROM demo_journals WHERE demo_id = ?', [demoId]); }
module.exports = { find, upsert, remove };
