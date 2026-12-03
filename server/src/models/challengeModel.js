/** v0.25 主题创作挑战。 */
const db = require('../config/db');

async function refreshStatuses() {
  await db.query(`UPDATE challenges SET status = CASE
    WHEN NOW() < start_at THEN 0 WHEN NOW() > end_at THEN 2 ELSE 1 END
    WHERE status IN (0, 1)`);
}

async function list({ pageSize = 20, offset = 0 } = {}) {
  await refreshStatuses();
  return db.query(
    `SELECT c.*, t.tag_name, (SELECT COUNT(*) FROM challenge_entries e WHERE e.challenge_id = c.id) AS entry_count
     FROM challenges c JOIN tag t ON t.tag_id = c.tag_id
     ORDER BY CASE c.status WHEN 1 THEN 0 WHEN 0 THEN 1 WHEN 2 THEN 2 ELSE 3 END, c.start_at DESC
     LIMIT ? OFFSET ?`,
    [pageSize, offset]
  );
}

async function current() {
  await refreshStatuses();
  const rows = await db.query(
    `SELECT c.*, t.tag_name FROM challenges c JOIN tag t ON t.tag_id = c.tag_id
     WHERE c.status = 1 ORDER BY c.start_at DESC LIMIT 1`
  );
  return rows[0] || null;
}

async function find(id) {
  await refreshStatuses();
  const rows = await db.query(
    `SELECT c.*, t.tag_name, (SELECT COUNT(*) FROM challenge_entries e WHERE e.challenge_id = c.id) AS entry_count
     FROM challenges c JOIN tag t ON t.tag_id = c.tag_id WHERE c.id = ? LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

async function create(data) {
  const result = await db.execute(
    `INSERT INTO challenges (title, intro, tag_id, start_at, end_at, status, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [data.title, data.intro, data.tagId, data.startAt, data.endAt, data.status, data.createdBy]
  );
  return result.insertId;
}

async function update(id, data) {
  const sets = [];
  const params = [];
  for (const [column, value] of Object.entries(data)) {
    if (value !== undefined) { sets.push(`${column} = ?`); params.push(value); }
  }
  if (!sets.length) return;
  params.push(id);
  await db.execute(`UPDATE challenges SET ${sets.join(', ')} WHERE id = ?`, params);
}

async function entries(challengeId, { pageSize = 50, offset = 0, publicOnly = true } = {}) {
  const where = publicOnly
    ? 'AND d.is_deleted = 0 AND d.is_public = 1 AND d.is_blocked = 0'
    : 'AND d.is_deleted = 0';
  return db.query(
    `SELECT e.id AS entry_id, e.challenge_id, e.demo_id, e.user_id, e.is_featured, e.created_at AS entered_at,
            d.*, u.nickname AS author_nickname, u.avatar AS author_avatar, u.status AS author_status,
            (SELECT dv.audio_url FROM demo_versions dv WHERE dv.demo_id = d.demo_id AND dv.version_no = d.current_version AND dv.is_deleted = 0 LIMIT 1) AS current_audio_url,
            (SELECT dv.duration_sec FROM demo_versions dv WHERE dv.demo_id = d.demo_id AND dv.version_no = d.current_version AND dv.is_deleted = 0 LIMIT 1) AS current_duration,
            0 AS is_available, (d.user_id = ?) AS is_owner
     FROM challenge_entries e JOIN music_demo d ON d.demo_id = e.demo_id
     JOIN \`user\` u ON u.user_id = d.user_id
     WHERE e.challenge_id = ? ${where}
     ORDER BY e.is_featured DESC, e.created_at DESC, e.id DESC LIMIT ? OFFSET ?`,
    [0, challengeId, pageSize, offset]
  );
}

async function entryCount(challengeId, publicOnly = true) {
  const where = publicOnly ? 'AND d.is_deleted = 0 AND d.is_public = 1 AND d.is_blocked = 0' : 'AND d.is_deleted = 0';
  const rows = await db.query(
    `SELECT COUNT(*) AS total FROM challenge_entries e JOIN music_demo d ON d.demo_id = e.demo_id
     WHERE e.challenge_id = ? ${where}`,
    [challengeId]
  );
  return Number(rows[0].total);
}

async function findEntry(challengeId, demoId) {
  const rows = await db.query('SELECT * FROM challenge_entries WHERE challenge_id = ? AND demo_id = ? LIMIT 1', [challengeId, demoId]);
  return rows[0] || null;
}

async function addEntry(challengeId, demoId, userId) {
  const result = await db.execute(
    'INSERT INTO challenge_entries (challenge_id, demo_id, user_id) VALUES (?, ?, ?)',
    [challengeId, demoId, userId]
  );
  return result.insertId;
}

async function feature(challengeId, demoId, value) {
  await db.execute('UPDATE challenge_entries SET is_featured = ? WHERE challenge_id = ? AND demo_id = ?', [value ? 1 : 0, challengeId, demoId]);
}

async function featuredCount(challengeId) {
  const rows = await db.query('SELECT COUNT(*) AS total FROM challenge_entries WHERE challenge_id = ? AND is_featured = 1', [challengeId]);
  return Number(rows[0].total);
}

async function entrants(challengeId) {
  return db.query('SELECT DISTINCT user_id FROM challenge_entries WHERE challenge_id = ?', [challengeId]);
}

async function creatorsToNotify(days) {
  return db.query(
    `SELECT DISTINCT user_id FROM music_demo WHERE is_deleted = 0 AND created_at >= DATE_SUB(NOW(), INTERVAL ${Number(days)} DAY)`
  );
}

module.exports = { refreshStatuses, list, current, find, create, update, entries, entryCount, findEntry, addEntry, feature, featuredCount, entrants, creatorsToNotify };
