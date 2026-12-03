/** v0.25 作品版本记录。主作品 audio_url 始终代表首版，current_version 指向当前版本。 */
const db = require('../config/db');

async function list(demoId) {
  return db.query(
    `SELECT id AS version_id, demo_id, version_no, audio_url, file_size, duration_sec, change_note, created_at
     FROM demo_versions WHERE demo_id = ? AND is_deleted = 0 ORDER BY version_no DESC`,
    [demoId]
  );
}

async function activeCount(demoId) {
  const rows = await db.query('SELECT COUNT(*) AS total FROM demo_versions WHERE demo_id = ? AND is_deleted = 0', [demoId]);
  return Number(rows[0].total);
}

async function maxVersionNo(demoId) {
  const rows = await db.query('SELECT COALESCE(MAX(version_no), 1) AS max_no FROM demo_versions WHERE demo_id = ?', [demoId]);
  return Number(rows[0].max_no);
}

async function findByNo(demoId, versionNo) {
  const rows = await db.query(
    'SELECT * FROM demo_versions WHERE demo_id = ? AND version_no = ? AND is_deleted = 0 LIMIT 1',
    [demoId, versionNo]
  );
  return rows[0] || null;
}

async function findById(demoId, versionId) {
  const rows = await db.query(
    'SELECT * FROM demo_versions WHERE id = ? AND demo_id = ? AND is_deleted = 0 LIMIT 1',
    [versionId, demoId]
  );
  return rows[0] || null;
}

async function create(demoId, data) {
  const result = await db.execute(
    `INSERT INTO demo_versions (demo_id, version_no, audio_url, file_size, duration_sec, change_note)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [demoId, data.versionNo, data.audioUrl, data.fileSize, data.durationSec, data.changeNote || null]
  );
  await db.execute('UPDATE music_demo SET current_version = ?, updated_at = NOW() WHERE demo_id = ?', [data.versionNo, demoId]);
  return result.insertId;
}

async function softDelete(versionId) {
  await db.execute('UPDATE demo_versions SET is_deleted = 1, deleted_at = NOW() WHERE id = ?', [versionId]);
}

async function latestActiveNo(demoId) {
  const rows = await db.query(
    'SELECT COALESCE(MAX(version_no), 1) AS max_no FROM demo_versions WHERE demo_id = ? AND is_deleted = 0',
    [demoId]
  );
  return Number(rows[0].max_no);
}

async function setCurrent(demoId, versionNo) {
  await db.execute('UPDATE music_demo SET current_version = ?, updated_at = NOW() WHERE demo_id = ?', [versionNo, demoId]);
}

async function cleanupDeleted(days = 30) {
  const rows = await db.query(
    `SELECT id, audio_url FROM demo_versions WHERE is_deleted = 1 AND deleted_at < DATE_SUB(NOW(), INTERVAL ${Number(days)} DAY)`
  );
  for (const row of rows) {
    const { removeUploadByUrl } = require('../utils/fileCleanup');
    removeUploadByUrl(row.audio_url);
  }
  const result = await db.execute(
    `DELETE FROM demo_versions WHERE is_deleted = 1 AND deleted_at < DATE_SUB(NOW(), INTERVAL ${Number(days)} DAY)`
  );
  return Number(result.affectedRows || 0);
}

module.exports = { list, activeCount, maxVersionNo, findByNo, findById, create, softDelete, latestActiveNo, setCurrent, cleanupDeleted };
