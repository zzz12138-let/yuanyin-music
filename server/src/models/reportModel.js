/**
 * 举报数据访问层（v0.12 开放提交与人工处理）。
 */
const db = require('../config/db');

async function create({ reporterId, targetType, targetId, reason, description }) {
  await db.execute(
    'INSERT INTO report (reporter_id, target_type, target_id, reason, description) VALUES (?, ?, ?, ?, ?)',
    [reporterId, targetType, targetId, reason, description || null]
  );
}

async function findPending(reporterId, targetType, targetId) {
  const rows = await db.query(
    'SELECT report_id FROM report WHERE reporter_id = ? AND target_type = ? AND target_id = ? AND status = 0 LIMIT 1',
    [reporterId, targetType, targetId]
  );
  return rows[0] || null;
}

async function findRecent(reporterId, targetType, targetId, hours = 24) {
  const rows = await db.query(
    `SELECT report_id, created_at FROM report
     WHERE reporter_id = ? AND target_type = ? AND target_id = ?
       AND created_at > DATE_SUB(NOW(), INTERVAL ${Number(hours)} HOUR)
     ORDER BY report_id DESC LIMIT 1`,
    [reporterId, targetType, targetId]
  );
  return rows[0] || null;
}

async function findById(reportId) {
  const rows = await db.query('SELECT * FROM report WHERE report_id = ? LIMIT 1', [reportId]);
  return rows[0] || null;
}

async function list({ pageSize, offset, status = null }) {
  const hasStatus = Number.isInteger(status);
  const where = hasStatus ? 'WHERE r.status = ?' : '';
  const params = hasStatus ? [status, pageSize, offset] : [pageSize, offset];
  return db.query(
    `SELECT r.*, u.nickname AS reporter_nickname,
       CASE r.target_type
         WHEN 1 THEN (SELECT title FROM music_demo WHERE demo_id = r.target_id)
         WHEN 2 THEN (SELECT nickname FROM \`user\` WHERE user_id = r.target_id)
         WHEN 3 THEN (SELECT title FROM playlist WHERE playlist_id = r.target_id)
         WHEN 4 THEN (SELECT LEFT(content, 30) FROM comment WHERE comment_id = r.target_id)
         WHEN 5 THEN (SELECT LEFT(content, 30) FROM community_post WHERE post_id = r.target_id)
         WHEN 6 THEN (SELECT title FROM recruit_post WHERE recruit_id = r.target_id)
         WHEN 7 THEN (SELECT LEFT(content, 30) FROM creator_guestbook WHERE id = r.target_id)
         WHEN 8 THEN (SELECT LEFT(content, 30) FROM demo_journals WHERE id = r.target_id)
         WHEN 9 THEN (SELECT LEFT(question, 30) FROM creator_quiz WHERE id = r.target_id)
         WHEN 10 THEN (SELECT LEFT(COALESCE(note, '接力片段'), 30) FROM relay_segment WHERE id = r.target_id)
         WHEN 11 THEN (SELECT LEFT(content, 30) FROM ai_generation WHERE id = r.target_id)
         WHEN 12 THEN (SELECT LEFT(question, 30) FROM challenge_quiz WHERE id = r.target_id)
         ELSE NULL
       END AS target_title
     FROM report r
     LEFT JOIN \`user\` u ON u.user_id = r.reporter_id
     ${where}
     ORDER BY r.report_id DESC
     LIMIT ? OFFSET ?`,
    params
  );
}

async function count(status = null) {
  const hasStatus = Number.isInteger(status);
  const rows = hasStatus
    ? await db.query('SELECT COUNT(*) AS total FROM report WHERE status = ?', [status])
    : await db.query('SELECT COUNT(*) AS total FROM report');
  return Number(rows[0].total);
}

async function updateStatus(reportId, status, handlerId, { remark = null, violationType = null, notifyReporter = 1 } = {}) {
  await db.execute(
    'UPDATE report SET status = ?, handler_id = ?, handle_time = NOW(), remark = ?, violation_type = ?, notify_reporter = ? WHERE report_id = ?',
    [status, handlerId, remark, violationType, notifyReporter ? 1 : 0, reportId]
  );
}

async function listMine(reporterId, { pageSize, offset }) {
  return db.query(
    `SELECT r.*,
       CASE r.target_type
         WHEN 1 THEN (SELECT title FROM music_demo WHERE demo_id = r.target_id)
         WHEN 2 THEN (SELECT nickname FROM \`user\` WHERE user_id = r.target_id)
         WHEN 3 THEN (SELECT title FROM playlist WHERE playlist_id = r.target_id)
         WHEN 4 THEN (SELECT LEFT(content, 30) FROM comment WHERE comment_id = r.target_id)
         WHEN 5 THEN (SELECT LEFT(content, 30) FROM community_post WHERE post_id = r.target_id)
         WHEN 6 THEN (SELECT title FROM recruit_post WHERE recruit_id = r.target_id)
         WHEN 7 THEN (SELECT LEFT(content, 30) FROM creator_guestbook WHERE id = r.target_id)
         WHEN 8 THEN (SELECT LEFT(content, 30) FROM demo_journals WHERE id = r.target_id)
         WHEN 9 THEN (SELECT LEFT(question, 30) FROM creator_quiz WHERE id = r.target_id)
         WHEN 10 THEN (SELECT LEFT(COALESCE(note, '接力片段'), 30) FROM relay_segment WHERE id = r.target_id)
         WHEN 11 THEN (SELECT LEFT(content, 30) FROM ai_generation WHERE id = r.target_id)
         ELSE NULL
       END AS target_title
     FROM report r WHERE r.reporter_id = ?
     ORDER BY r.report_id DESC LIMIT ? OFFSET ?`,
    [reporterId, pageSize, offset]
  );
}

async function countMine(reporterId) {
  const rows = await db.query('SELECT COUNT(*) AS total FROM report WHERE reporter_id = ?', [reporterId]);
  return Number(rows[0].total);
}

module.exports = { create, findPending, findRecent, findById, list, count, listMine, countMine, updateStatus };
