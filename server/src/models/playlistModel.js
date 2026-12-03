/**
 * 歌单数据访问层（含歌单收藏）。
 */
const db = require('../config/db');

const PLAYLIST_FIELDS =
  'p.playlist_id, p.user_id, p.title, p.description, p.cover_url, p.is_public, p.collect_count, p.is_deleted, p.delete_time, p.created_at, p.updated_at';

const AUTHOR_FIELDS = `CASE WHEN u.delete_status = 2 THEN '已注销用户' ELSE u.nickname END AS author_nickname,
  CASE WHEN u.delete_status = 2 THEN '/uploads/avatar/default.png' ELSE u.avatar END AS author_avatar`;

async function create({ userId, title, description, coverUrl, isPublic }) {
  const result = await db.execute(
    'INSERT INTO playlist (user_id, title, description, cover_url, is_public) VALUES (?, ?, ?, ?, ?)',
    [userId, title, description, coverUrl || null, isPublic]
  );
  return result.insertId;
}

async function findById(playlistId) {
  const rows = await db.query(
    `SELECT ${PLAYLIST_FIELDS}, ${AUTHOR_FIELDS}
     FROM playlist p JOIN \`user\` u ON u.user_id = p.user_id
     WHERE p.playlist_id = ? LIMIT 1`,
    [playlistId]
  );
  return rows[0] || null;
}

async function listMine(userId) {
  return db.query(
    `SELECT ${PLAYLIST_FIELDS}, ${AUTHOR_FIELDS},
            (SELECT COUNT(*) FROM playlist_item pi WHERE pi.playlist_id = p.playlist_id) AS item_count
     FROM playlist p JOIN \`user\` u ON u.user_id = p.user_id
     WHERE p.user_id = ? AND p.is_deleted = 0
     ORDER BY p.created_at DESC, p.playlist_id DESC`,
    [userId]
  );
}

async function listPublic({ pageSize, offset, excludeUserId = 0 }) {
  return db.query(
    `SELECT ${PLAYLIST_FIELDS}, ${AUTHOR_FIELDS},
            (SELECT COUNT(*) FROM playlist_item pi WHERE pi.playlist_id = p.playlist_id) AS item_count
     FROM playlist p JOIN \`user\` u ON u.user_id = p.user_id
     WHERE p.is_public = 1 AND p.is_deleted = 0 AND p.user_id <> ?
     ORDER BY p.created_at DESC, p.playlist_id DESC
     LIMIT ? OFFSET ?`,
    [excludeUserId, pageSize, offset]
  );
}

async function countPublic(excludeUserId = 0) {
  const rows = await db.query(
    'SELECT COUNT(*) AS total FROM playlist WHERE is_public = 1 AND is_deleted = 0 AND user_id <> ?',
    [excludeUserId]
  );
  return Number(rows[0].total);
}

async function listItems(playlistId, viewerId = 0) {
  return db.query(
    `SELECT pi.sort, pi.created_at AS added_at,
            d.demo_id, d.user_id, d.title, d.category, d.cover_url, d.audio_url, d.duration,
            d.play_count, d.collect_count, d.is_public, d.is_deleted,
            (d.is_deleted = 0 AND (d.is_public = 1 OR d.user_id = ?)) AS is_available,
            CASE WHEN u.delete_status = 2 THEN '已注销用户' ELSE u.nickname END AS author_nickname,
            CASE WHEN u.delete_status = 2 THEN '/uploads/avatar/default.png' ELSE u.avatar END AS author_avatar
     FROM playlist_item pi
     JOIN music_demo d ON d.demo_id = pi.demo_id
     JOIN \`user\` u ON u.user_id = d.user_id
     WHERE pi.playlist_id = ?
     ORDER BY pi.sort ASC, pi.id ASC`,
    [viewerId, playlistId]
  );
}

async function addItem(playlistId, demoId) {
  const rows = await db.query('SELECT COALESCE(MAX(sort), 0) AS maxSort FROM playlist_item WHERE playlist_id = ?', [
    playlistId,
  ]);
  const nextSort = Number(rows[0].maxSort) + 1;
  const result = await db.execute(
    'INSERT IGNORE INTO playlist_item (playlist_id, demo_id, sort) VALUES (?, ?, ?)',
    [playlistId, demoId, nextSort]
  );
  return result.affectedRows > 0;
}

async function removeItem(playlistId, demoId) {
  const result = await db.execute('DELETE FROM playlist_item WHERE playlist_id = ? AND demo_id = ?', [
    playlistId,
    demoId,
  ]);
  return result.affectedRows > 0;
}

async function reorder(playlistId, demoIds) {
  await db.transaction(async (conn) => {
    for (let i = 0; i < demoIds.length; i++) {
      await conn.execute('UPDATE playlist_item SET sort = ? WHERE playlist_id = ? AND demo_id = ?', [
        i + 1,
        playlistId,
        demoIds[i],
      ]);
    }
  });
}

async function softDelete(playlistId) {
  await db.execute('UPDATE playlist SET is_deleted = 1, delete_time = NOW() WHERE playlist_id = ?', [playlistId]);
}

async function restore(playlistId) {
  await db.execute('UPDATE playlist SET is_deleted = 0, delete_time = NULL WHERE playlist_id = ?', [playlistId]);
}

async function permanentDelete(playlistId) {
  await db.execute('DELETE FROM playlist WHERE playlist_id = ?', [playlistId]);
}

async function findExpiredDeleted(days) {
  return db.query(
    'SELECT playlist_id FROM playlist WHERE is_deleted = 1 AND delete_time IS NOT NULL AND delete_time <= DATE_SUB(NOW(), INTERVAL ? DAY)',
    [days]
  );
}

async function isCollected(userId, playlistId) {
  const rows = await db.query('SELECT id FROM user_collect_playlist WHERE user_id = ? AND playlist_id = ? LIMIT 1', [
    userId,
    playlistId,
  ]);
  return Boolean(rows[0]);
}

async function addCollect(userId, playlistId) {
  const result = await db.execute(
    'INSERT IGNORE INTO user_collect_playlist (user_id, playlist_id) VALUES (?, ?)',
    [userId, playlistId]
  );
  if (result.affectedRows > 0) {
    await db.execute('UPDATE playlist SET collect_count = collect_count + 1 WHERE playlist_id = ?', [playlistId]);
    return true;
  }
  return false;
}

async function removeCollect(userId, playlistId) {
  const result = await db.execute('DELETE FROM user_collect_playlist WHERE user_id = ? AND playlist_id = ?', [
    userId,
    playlistId,
  ]);
  if (result.affectedRows > 0) {
    await db.execute(
      'UPDATE playlist SET collect_count = GREATEST(0, CAST(collect_count AS SIGNED) - 1) WHERE playlist_id = ?',
      [playlistId]
    );
    return true;
  }
  return false;
}

async function updateCover(playlistId, coverUrl) {
  await db.execute('UPDATE playlist SET cover_url = ? WHERE playlist_id = ?', [coverUrl, playlistId]);
}

module.exports = {
  create,
  findById,
  listMine,
  listPublic,
  countPublic,
  listItems,
  addItem,
  removeItem,
  reorder,
  softDelete,
  restore,
  permanentDelete,
  findExpiredDeleted,
  isCollected,
  addCollect,
  removeCollect,
  updateCover,
};
