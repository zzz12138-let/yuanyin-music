/** v0.27 Demo 共创接力数据层。 */
const db = require('../config/db');
const { RELAY_ARCHIVE_DAYS } = require('../utils/constants');

async function refreshStatuses() {
  await db.query(
    `UPDATE relay_activity SET status = 1
     WHERE status = 0 AND start_at <= NOW() AND end_at >= NOW()`
  );
  await db.query(
    `UPDATE relay_activity SET status = 3
     WHERE status IN (0, 1) AND end_at < DATE_SUB(NOW(), INTERVAL ${Number(RELAY_ARCHIVE_DAYS)} DAY)`
  );
}

async function list({ initiatorType = 1, communityId = null, pageSize = 20, offset = 0 } = {}) {
  await refreshStatuses();
  const params = [initiatorType];
  let where = 'WHERE r.initiator_type = ? AND r.status IN (0,1,2)';
  if (initiatorType === 2) {
    where += ' AND r.community_id = ?';
    params.push(communityId);
  }
  params.push(pageSize, offset);
  return db.query(
    `SELECT r.*, u.nickname AS owner_nickname, c.name AS community_name,
       (SELECT COUNT(*) FROM relay_segment s WHERE s.activity_id = r.id) AS segment_count,
       (SELECT COUNT(*) FROM relay_participant p WHERE p.activity_id = r.id AND p.status = 1) AS participant_count
     FROM relay_activity r
     JOIN \`user\` u ON u.user_id = r.owner_id
     LEFT JOIN community c ON c.community_id = r.community_id
     ${where} ORDER BY CASE r.status WHEN 1 THEN 0 WHEN 0 THEN 1 ELSE 2 END, r.created_at DESC
     LIMIT ? OFFSET ?`,
    params
  );
}

async function find(id) {
  await refreshStatuses();
  const rows = await db.query(
    `SELECT r.*, u.nickname AS owner_nickname, c.name AS community_name,
       (SELECT COUNT(*) FROM relay_segment s WHERE s.activity_id = r.id) AS segment_count,
       (SELECT COUNT(*) FROM relay_participant p WHERE p.activity_id = r.id AND p.status = 1) AS participant_count
     FROM relay_activity r JOIN \`user\` u ON u.user_id = r.owner_id
     LEFT JOIN community c ON c.community_id = r.community_id
     WHERE r.id = ? LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

async function create(data) {
  const result = await db.execute(
    `INSERT INTO relay_activity
      (initiator_type, community_id, owner_id, title, intro, rules, bars_total, bars_current, status, start_at, end_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
    [
      data.initiatorType, data.communityId || null, data.ownerId, data.title, data.intro,
      data.rules || null, data.barsTotal, data.status, data.startAt, data.endAt,
    ]
  );
  return find(result.insertId);
}

async function updateStatus(id, status) {
  await db.execute('UPDATE relay_activity SET status = ? WHERE id = ?', [status, id]);
}

async function participants(activityId) {
  return db.query(
    `SELECT p.*, u.nickname, u.avatar,
       (SELECT s.bar_no FROM relay_segment s WHERE s.activity_id = p.activity_id AND s.user_id = p.user_id LIMIT 1) AS submitted_bar
     FROM relay_participant p JOIN \`user\` u ON u.user_id = p.user_id
     WHERE p.activity_id = ? AND p.status = 1 ORDER BY p.queue_no ASC`,
    [activityId]
  );
}

async function myParticipant(activityId, userId) {
  const rows = await db.query(
    'SELECT * FROM relay_participant WHERE activity_id = ? AND user_id = ? LIMIT 1',
    [activityId, userId]
  );
  return rows[0] || null;
}

async function signup(activityId, userId) {
  const rows = await db.query('SELECT COUNT(*) AS total FROM relay_participant WHERE activity_id = ? AND status = 1', [activityId]);
  const queueNo = Number(rows[0].total) + 1;
  const result = await db.execute(
    'INSERT INTO relay_participant (activity_id, user_id, queue_no) VALUES (?, ?, ?)',
    [activityId, userId, queueNo]
  );
  return { id: result.insertId, queueNo };
}

async function segments(activityId) {
  return db.query(
    `SELECT s.*, u.nickname, u.avatar FROM relay_segment s JOIN \`user\` u ON u.user_id = s.user_id
     WHERE s.activity_id = ? ORDER BY s.bar_no ASC`,
    [activityId]
  );
}

async function addSegment({ activityId, userId, barNo, audioUrl, durationSec, note }) {
  const result = await db.execute(
    `INSERT INTO relay_segment (activity_id, user_id, bar_no, audio_url, duration_sec, note)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [activityId, userId, barNo, audioUrl, durationSec, note || null]
  );
  await db.execute('UPDATE relay_activity SET bars_current = ? WHERE id = ?', [barNo, activityId]);
  return result.insertId;
}

async function archiveExpired() {
  const result = await db.query(
    `UPDATE relay_activity SET status = 3
     WHERE status IN (0,1) AND end_at < DATE_SUB(NOW(), INTERVAL ${Number(RELAY_ARCHIVE_DAYS)} DAY)`
  );
  return Number(result.affectedRows || 0);
}

module.exports = { refreshStatuses, list, find, create, updateStatus, participants, myParticipant, signup, segments, addSegment, archiveExpired };
