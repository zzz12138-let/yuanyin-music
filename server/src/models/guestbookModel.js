/** v0.25 创作者公开留言板。 */
const db = require('../config/db');

async function owner(id) {
  const rows = await db.query('SELECT user_id, nickname, guestbook_enabled, status, delete_status FROM `user` WHERE user_id = ? LIMIT 1', [id]);
  return rows[0] || null;
}

async function list(ownerId, { pageSize, offset }) {
  return db.query(
    `SELECT g.id, g.owner_id, g.author_id, g.content, g.is_pinned, g.created_at,
            CASE WHEN u.delete_status = 2 THEN '已注销用户' ELSE u.nickname END AS author_nickname,
            CASE WHEN u.delete_status = 2 THEN '/uploads/avatar/default.png' ELSE u.avatar END AS author_avatar
     FROM creator_guestbook g JOIN \`user\` u ON u.user_id = g.author_id
     WHERE g.owner_id = ? AND g.status = 0
     ORDER BY g.is_pinned DESC, g.created_at DESC, g.id DESC
     LIMIT ? OFFSET ?`,
    [ownerId, pageSize, offset]
  );
}

async function count(ownerId) {
  const rows = await db.query('SELECT COUNT(*) AS total FROM creator_guestbook WHERE owner_id = ? AND status = 0', [ownerId]);
  return Number(rows[0].total);
}

async function recentByAuthor(ownerId, authorId, seconds) {
  const rows = await db.query(
    `SELECT id FROM creator_guestbook WHERE owner_id = ? AND author_id = ? AND status = 0
     AND created_at > DATE_SUB(NOW(), INTERVAL ${Number(seconds)} SECOND) LIMIT 1`,
    [ownerId, authorId]
  );
  return Boolean(rows[0]);
}

async function create({ ownerId, authorId, content }) {
  const result = await db.execute(
    'INSERT INTO creator_guestbook (owner_id, author_id, content) VALUES (?, ?, ?)',
    [ownerId, authorId, content]
  );
  return result.insertId;
}

async function find(id) {
  const rows = await db.query('SELECT * FROM creator_guestbook WHERE id = ? LIMIT 1', [id]);
  return rows[0] || null;
}

async function remove(id) {
  await db.execute('UPDATE creator_guestbook SET status = 1 WHERE id = ?', [id]);
}

async function pin(ownerId, id, value) {
  await db.execute('UPDATE creator_guestbook SET is_pinned = 0 WHERE owner_id = ?', [ownerId]);
  if (value) await db.execute('UPDATE creator_guestbook SET is_pinned = 1 WHERE id = ? AND owner_id = ?', [id, ownerId]);
}

async function setEnabled(ownerId, enabled) {
  await db.execute('UPDATE `user` SET guestbook_enabled = ? WHERE user_id = ?', [enabled ? 1 : 0, ownerId]);
}

module.exports = { owner, list, count, recentByAuthor, create, find, remove, pin, setEnabled };
