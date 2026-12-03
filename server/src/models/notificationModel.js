/**
 * 站内通知数据访问层。
 */
const db = require('../config/db');

function buildFilter(userId, { type = null, types = null } = {}) {
  const list = Array.isArray(types) && types.length ? types : null;
  if (list) {
    return { where: `AND type IN (${list.map(() => '?').join(',')})`, params: [userId, ...list] };
  }
  if (type) return { where: 'AND type = ?', params: [userId, type] };
  return { where: '', params: [userId] };
}

async function list(userId, { type = null, types = null, pageSize, offset }) {
  const { where, params } = buildFilter(userId, { type, types });
  return db.query(
    `SELECT notification_id, type, title, content, link, is_read, created_at
     FROM notification WHERE user_id = ? ${where}
     ORDER BY notification_id DESC LIMIT ? OFFSET ?`,
    [...params, pageSize, offset]
  );
}

async function count(userId, type = null, types = null) {
  const filter = buildFilter(userId, { type, types });
  const rows = await db.query(`SELECT COUNT(*) AS total FROM notification WHERE user_id = ? ${filter.where}`, filter.params);
  return Number(rows[0].total);
}

async function unreadCount(userId) {
  const rows = await db.query('SELECT COUNT(*) AS total FROM notification WHERE user_id = ? AND is_read = 0', [userId]);
  return Number(rows[0].total);
}

async function markRead(userId, id) {
  await db.execute('UPDATE notification SET is_read = 1 WHERE notification_id = ? AND user_id = ?', [id, userId]);
}

async function markAllRead(userId, { type = null, types = null } = {}) {
  const filter = buildFilter(userId, { type, types });
  await db.execute(`UPDATE notification SET is_read = 1 WHERE user_id = ? AND is_read = 0 ${filter.where}`, filter.params);
}

async function cleanup(days = 30) {
  const result = await db.query('DELETE FROM notification WHERE created_at < DATE_SUB(NOW(), INTERVAL ? DAY)', [days]);
  return Number(result.affectedRows || 0);
}

module.exports = { list, count, unreadCount, markRead, markAllRead, cleanup };
