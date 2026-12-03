/**
 * v0.23 个人作品合集。合集只收纳本人作品，与「收藏歌单」分离。
 */
const db = require('../config/db');

const COVER_SQL = `(SELECT COALESCE(c.cover_url, d.cover_url)
  FROM work_collection_item i JOIN music_demo d ON d.demo_id = i.demo_id
  WHERE i.collection_id = c.collection_id ORDER BY i.sort_order ASC, i.item_id ASC LIMIT 1)`;

async function countByUser(userId) {
  const rows = await db.query('SELECT COUNT(*) AS total FROM work_collection WHERE user_id = ?', [userId]);
  return Number(rows[0].total);
}

async function listByUser(userId, { publicOnly = false } = {}) {
  const where = publicOnly ? 'AND c.is_public = 1' : '';
  return db.query(
    `SELECT c.*, ${COVER_SQL} AS auto_cover,
       (SELECT COUNT(*) FROM work_collection_item i WHERE i.collection_id = c.collection_id) AS item_count
     FROM work_collection c WHERE c.user_id = ? AND c.deleted_at IS NULL ${where}
     ORDER BY c.updated_at DESC, c.collection_id DESC`,
    [userId]
  );
}

async function listTrash(userId) {
  return db.query(
    `SELECT c.*, ${COVER_SQL} AS auto_cover,
       (SELECT COUNT(*) FROM work_collection_item i WHERE i.collection_id = c.collection_id) AS item_count
     FROM work_collection c WHERE c.user_id = ? AND c.deleted_at IS NOT NULL
     ORDER BY c.deleted_at DESC, c.collection_id DESC`,
    [userId]
  );
}

async function findById(collectionId) {
  const rows = await db.query(
    `SELECT c.*, ${COVER_SQL} AS auto_cover,
       (SELECT COUNT(*) FROM work_collection_item i WHERE i.collection_id = c.collection_id) AS item_count
     FROM work_collection c WHERE c.collection_id = ? LIMIT 1`,
    [collectionId]
  );
  return rows[0] || null;
}

async function items(collectionId) {
  return db.query(
    `SELECT i.item_id, i.sort_order, i.created_at AS added_at,
       d.demo_id, d.title, d.cover_url, d.audio_url, d.duration, d.category,
       d.is_public, d.is_deleted, d.is_blocked, d.user_id
     FROM work_collection_item i JOIN music_demo d ON d.demo_id = i.demo_id
     WHERE i.collection_id = ? ORDER BY i.sort_order ASC, i.item_id ASC`,
    [collectionId]
  );
}

async function create(data) {
  const result = await db.execute(
    'INSERT INTO work_collection (user_id, title, description, cover_url, is_public) VALUES (?, ?, ?, ?, ?)',
    [data.userId, data.title, data.description || null, data.coverUrl || null, data.isPublic ? 1 : 0]
  );
  return result.insertId;
}

async function update(collectionId, data) {
  await db.execute(
    'UPDATE work_collection SET title = ?, description = ?, cover_url = ?, is_public = ? WHERE collection_id = ?',
    [data.title, data.description || null, data.coverUrl || null, data.isPublic ? 1 : 0, collectionId]
  );
}

async function remove(collectionId) {
  await db.execute('UPDATE work_collection SET deleted_at = NOW(), share_key = NULL, share_expires_at = NULL WHERE collection_id = ?', [collectionId]);
}

async function restore(collectionId) {
  await db.execute('UPDATE work_collection SET deleted_at = NULL WHERE collection_id = ?', [collectionId]);
}

async function permanentDelete(collectionId) {
  await db.execute('DELETE FROM work_collection WHERE collection_id = ?', [collectionId]);
}

async function purgeExpired(days = 30) {
  const result = await db.query(
    `DELETE FROM work_collection WHERE deleted_at IS NOT NULL AND deleted_at <= DATE_SUB(NOW(), INTERVAL ${Number(days)} DAY)`
  );
  return result.affectedRows || 0;
}

async function setShare(collectionId, shareKey, expiresAt) {
  await db.execute('UPDATE work_collection SET share_key = ?, share_expires_at = ? WHERE collection_id = ?', [
    shareKey,
    expiresAt,
    collectionId,
  ]);
}

async function clearShare(collectionId) {
  await db.execute('UPDATE work_collection SET share_key = NULL, share_expires_at = NULL WHERE collection_id = ?', [collectionId]);
}

async function findByShareKey(shareKey) {
  const rows = await db.query(
    `SELECT c.*, ${COVER_SQL} AS auto_cover,
       (SELECT COUNT(*) FROM work_collection_item i WHERE i.collection_id = c.collection_id) AS item_count,
       u.nickname, u.avatar, u.delete_status
     FROM work_collection c JOIN \`user\` u ON u.user_id = c.user_id
     WHERE c.share_key = ? LIMIT 1`,
    [shareKey]
  );
  return rows[0] || null;
}

async function findItem(collectionId, demoId) {
  const rows = await db.query(
    'SELECT * FROM work_collection_item WHERE collection_id = ? AND demo_id = ? LIMIT 1',
    [collectionId, demoId]
  );
  return rows[0] || null;
}

async function addItem(collectionId, demoId) {
  const rows = await db.query(
    'SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order FROM work_collection_item WHERE collection_id = ?',
    [collectionId]
  );
  await db.execute(
    'INSERT INTO work_collection_item (collection_id, demo_id, sort_order) VALUES (?, ?, ?)',
    [collectionId, demoId, Number(rows[0].next_order)]
  );
}

async function removeItem(collectionId, demoId) {
  await db.execute('DELETE FROM work_collection_item WHERE collection_id = ? AND demo_id = ?', [collectionId, demoId]);
}

async function reorder(collectionId, demoIds) {
  for (let index = 0; index < demoIds.length; index += 1) {
    await db.execute('UPDATE work_collection_item SET sort_order = ? WHERE collection_id = ? AND demo_id = ?', [
      index,
      collectionId,
      demoIds[index],
    ]);
  }
}

module.exports = {
  countByUser,
  listByUser,
  listTrash,
  findById,
  items,
  create,
  update,
  remove,
  restore,
  permanentDelete,
  purgeExpired,
  setShare,
  clearShare,
  findByShareKey,
  findItem,
  addItem,
  removeItem,
  reorder,
};
