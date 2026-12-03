/**
 * 联合创作招募数据访问层。
 */
const db = require('../config/db');

async function create(data) {
  const result = await db.execute(
    `INSERT INTO recruit_post (user_id, title, content, images, tags, status, comment_enabled)
     VALUES (?, ?, ?, ?, ?, 1, ?)`,
    [data.userId, data.title, data.content, data.images ? JSON.stringify(data.images) : null, data.tags || null, data.commentEnabled ? 1 : 0]
  );
  return result.insertId;
}

async function findById(recruitId) {
  const rows = await db.query(
    `SELECT r.*, u.nickname, u.avatar, u.delete_status, u.follow_public, u.bio, u.created_at AS user_created_at
     FROM recruit_post r JOIN \`user\` u ON u.user_id = r.user_id WHERE r.recruit_id = ? LIMIT 1`,
    [recruitId]
  );
  return rows[0] || null;
}

async function list({ keyword = '', status = null, pageSize, offset }) {
  const where = ['r.is_deleted = 0'];
  const params = [];
  if (keyword) {
    where.push('(r.title LIKE ? OR r.content LIKE ? OR r.tags LIKE ?)');
    params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }
  if (status) {
    where.push('r.status = ?');
    params.push(status);
  }
  return db.query(
    `SELECT r.*, u.nickname, u.avatar, u.delete_status, u.follow_public, u.bio, u.created_at AS user_created_at
     FROM recruit_post r JOIN \`user\` u ON u.user_id = r.user_id
     WHERE ${where.join(' AND ')} ORDER BY r.created_at DESC, r.recruit_id DESC LIMIT ? OFFSET ?`,
    [...params, pageSize, offset]
  );
}

async function count({ keyword = '', status = null } = {}) {
  const where = ['r.is_deleted = 0'];
  const params = [];
  if (keyword) {
    where.push('(r.title LIKE ? OR r.content LIKE ? OR r.tags LIKE ?)');
    params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }
  if (status) {
    where.push('r.status = ?');
    params.push(status);
  }
  const rows = await db.query(`SELECT COUNT(*) AS total FROM recruit_post r WHERE ${where.join(' AND ')}`, params);
  return Number(rows[0].total);
}

async function listMine(userId) {
  return db.query('SELECT * FROM recruit_post WHERE user_id = ? AND is_deleted = 0 ORDER BY recruit_id DESC', [userId]);
}

async function update(recruitId, data) {
  await db.execute(
    'UPDATE recruit_post SET title = ?, content = ?, images = ?, tags = ?, last_active_at = NOW() WHERE recruit_id = ?',
    [data.title, data.content, data.images ? JSON.stringify(data.images) : null, data.tags || null, recruitId]
  );
}

async function setStatus(recruitId, status, resultDemoId = null) {
  await db.execute('UPDATE recruit_post SET status = ?, result_demo_id = ?, last_active_at = NOW() WHERE recruit_id = ?', [
    status,
    resultDemoId,
    recruitId,
  ]);
}

async function listResults(recruitId) {
  return db.query(
    `SELECT rr.result_id, rr.demo_id, rr.created_at,
       d.title, d.cover_url, d.duration, d.user_id, d.is_public, d.is_deleted, d.is_blocked
     FROM recruit_result rr JOIN music_demo d ON d.demo_id = rr.demo_id
     WHERE rr.recruit_id = ? ORDER BY rr.created_at ASC, rr.result_id ASC`,
    [recruitId]
  );
}

async function syncResults(recruitId, demoIds) {
  await db.execute('DELETE FROM recruit_result WHERE recruit_id = ?', [recruitId]);
  for (const demoId of demoIds) {
    await db.execute('INSERT INTO recruit_result (recruit_id, demo_id) VALUES (?, ?)', [recruitId, demoId]);
  }
}

async function findSourceByDemo(demoId) {
  const rows = await db.query(
    `SELECT r.recruit_id, r.title, r.status, r.is_deleted
     FROM recruit_result rr JOIN recruit_post r ON r.recruit_id = rr.recruit_id
     WHERE rr.demo_id = ? AND r.is_deleted = 0 ORDER BY rr.result_id ASC LIMIT 1`,
    [demoId]
  );
  return rows[0] || null;
}

async function reactivate(recruitId) {
  await db.execute("UPDATE recruit_post SET status = 1, last_active_at = NOW() WHERE recruit_id = ?", [recruitId]);
}

async function softDelete(recruitId) {
  await db.execute('UPDATE recruit_post SET is_deleted = 1 WHERE recruit_id = ?', [recruitId]);
}

module.exports = { create, findById, list, count, listMine, update, setStatus, listResults, syncResults, findSourceByDemo, reactivate, softDelete };
