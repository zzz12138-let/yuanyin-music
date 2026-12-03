/**
 * 管理员操作留痕：写入数据库 + 独立日志文件。
 */
const db = require('../config/db');
const logger = require('../utils/logger');

async function create({ adminId, action, targetType = null, targetId = null, detail = null, ip = null }) {
  await db.execute(
    'INSERT INTO admin_operation_log (admin_id, action, target_type, target_id, detail, ip) VALUES (?, ?, ?, ?, ?, ?)',
    [adminId, action, targetType, targetId, detail, ip]
  );
  logger.admin(`admin=${adminId} action=${action} target=${targetType || '-'}:${targetId || '-'} detail=${detail || '-'} ip=${ip || '-'}`);
}

function buildWhere({ action, adminId, from, to } = {}) {
  const where = [];
  const params = [];
  if (action) { where.push('l.action = ?'); params.push(action); }
  if (adminId) { where.push('l.admin_id = ?'); params.push(adminId); }
  if (from) { where.push('l.created_at >= ?'); params.push(`${from} 00:00:00`); }
  if (to) { where.push('l.created_at <= ?'); params.push(`${to} 23:59:59`); }
  return { sql: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

async function list({ pageSize, offset, ...filters }) {
  const { sql, params } = buildWhere(filters);
  return db.query(
    `SELECT l.*, u.nickname AS admin_nickname, u.username AS admin_username
     FROM admin_operation_log l
     LEFT JOIN \`user\` u ON u.user_id = l.admin_id
     ${sql}
     ORDER BY l.log_id DESC
     LIMIT ? OFFSET ?`,
    [...params, pageSize, offset]
  );
}

async function count(filters = {}) {
  const { sql, params } = buildWhere(filters);
  const rows = await db.query(`SELECT COUNT(*) AS total FROM admin_operation_log l ${sql}`, params);
  return Number(rows[0].total);
}

module.exports = { create, list, count };
