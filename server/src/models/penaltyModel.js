/**
 * 分级处罚与申诉数据访问层。
 */
const db = require('../config/db');

async function create(data) {
  const result = await db.execute(
    `INSERT INTO penalty (user_id, admin_id, level, reason, content_type, content_id, mute_days, end_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [data.userId, data.adminId, data.level, data.reason, data.contentType || null, data.contentId || null, data.muteDays || null, data.endAt || null]
  );
  return result.insertId;
}

async function findById(penaltyId) {
  const rows = await db.query('SELECT * FROM penalty WHERE penalty_id = ? LIMIT 1', [penaltyId]);
  return rows[0] || null;
}

async function listAdmin({ pageSize, offset }) {
  return db.query(
    `SELECT p.*, u.nickname, u.username, a.nickname AS admin_nickname
     FROM penalty p JOIN \`user\` u ON u.user_id = p.user_id
     LEFT JOIN \`user\` a ON a.user_id = p.admin_id
     ORDER BY p.penalty_id DESC LIMIT ? OFFSET ?`,
    [pageSize, offset]
  );
}

async function countAdmin() {
  const rows = await db.query('SELECT COUNT(*) AS total FROM penalty');
  return Number(rows[0].total);
}

async function listMine(userId) {
  return db.query(
    `SELECT p.*, a.appeal_id, a.status AS appeal_status
     FROM penalty p LEFT JOIN appeal a ON a.penalty_id = p.penalty_id
     WHERE p.user_id = ? ORDER BY p.penalty_id DESC`,
    [userId]
  );
}

async function createAppeal(penaltyId, userId, content) {
  const result = await db.execute('INSERT INTO appeal (penalty_id, user_id, content) VALUES (?, ?, ?)', [
    penaltyId,
    userId,
    content,
  ]);
  return result.insertId;
}

async function findAppealByPenalty(penaltyId) {
  const rows = await db.query('SELECT * FROM appeal WHERE penalty_id = ? LIMIT 1', [penaltyId]);
  return rows[0] || null;
}

async function listAppeals(status, { pageSize, offset }) {
  return db.query(
    `SELECT a.*, u.nickname, u.username, p.level, p.reason, p.content_type, p.content_id, p.mute_days
     FROM appeal a JOIN \`user\` u ON u.user_id = a.user_id
     JOIN penalty p ON p.penalty_id = a.penalty_id
     WHERE a.status = ? ORDER BY a.appeal_id ASC LIMIT ? OFFSET ?`,
    [status, pageSize, offset]
  );
}

async function handleAppeal(appealId, status, handlerId) {
  await db.execute('UPDATE appeal SET status = ?, handler_id = ?, handled_at = NOW() WHERE appeal_id = ?', [
    status,
    handlerId,
    appealId,
  ]);
}

async function countAppeals(status) {
  const rows = await db.query('SELECT COUNT(*) AS total FROM appeal WHERE status = ?', [status]);
  return Number(rows[0].total);
}

module.exports = {
  create,
  findById,
  listAdmin,
  countAdmin,
  listMine,
  createAppeal,
  findAppealByPenalty,
  listAppeals,
  handleAppeal,
  countAppeals,
};
