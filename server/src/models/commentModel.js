/**
 * 通用评论数据访问层：作品 / 社群帖子 / 招募帖。
 */
const db = require('../config/db');

const USER_FIELDS = 'u.nickname, u.avatar, u.delete_status, u.status AS user_status';

async function list(targetType, targetId, viewerId, { sort = 'time', pageSize, offset }) {
  const order = sort === 'like' ? 'c.like_count DESC, c.created_at ASC' : 'c.created_at ASC';
  const mains = await db.query(
    `SELECT c.*, ${USER_FIELDS},
       EXISTS(SELECT 1 FROM comment_like l WHERE l.comment_id = c.comment_id AND l.user_id = ?) AS liked
     FROM comment c JOIN \`user\` u ON u.user_id = c.user_id
     WHERE c.target_type = ? AND c.target_id = ? AND c.parent_id = 0 AND c.is_deleted = 0
     ORDER BY c.is_pinned DESC, ${order}, c.comment_id ASC
     LIMIT ? OFFSET ?`,
    [viewerId, targetType, targetId, pageSize, offset]
  );

  const ids = mains.map((row) => row.comment_id);
  let replies = [];
  if (ids.length) {
    replies = await db.query(
      `SELECT c.*, ${USER_FIELDS},
         EXISTS(SELECT 1 FROM comment_like l WHERE l.comment_id = c.comment_id AND l.user_id = ?) AS liked
       FROM comment c JOIN \`user\` u ON u.user_id = c.user_id
       WHERE c.parent_id IN (?) AND c.is_deleted = 0
       ORDER BY c.created_at ASC, c.comment_id ASC`,
      [viewerId, ids]
    );
  }

  const replyMap = new Map();
  for (const row of replies) {
    if (!replyMap.has(row.parent_id)) replyMap.set(row.parent_id, []);
    replyMap.get(row.parent_id).push(row);
  }
  return mains.map((row) => ({ ...row, replies: replyMap.get(row.comment_id) || [] }));
}

async function count(targetType, targetId) {
  const rows = await db.query(
    'SELECT COUNT(*) AS total FROM comment WHERE target_type = ? AND target_id = ? AND parent_id = 0 AND is_deleted = 0',
    [targetType, targetId]
  );
  return Number(rows[0].total);
}

async function findById(commentId) {
  const rows = await db.query('SELECT * FROM comment WHERE comment_id = ? LIMIT 1', [commentId]);
  return rows[0] || null;
}

async function create({ demoId, targetType, targetId, userId, content, parentId }) {
  const result = await db.execute(
    'INSERT INTO comment (demo_id, target_type, target_id, user_id, content, parent_id) VALUES (?, ?, ?, ?, ?, ?)',
    [demoId, targetType, targetId, userId, content, parentId]
  );
  return result.insertId;
}

async function softDelete(comment) {
  if (Number(comment.parent_id) === 0) {
    await db.execute('UPDATE comment SET is_deleted = 1 WHERE parent_id = ?', [comment.comment_id]);
    await db.execute('DELETE l FROM comment_like l JOIN comment c ON c.comment_id = l.comment_id WHERE c.parent_id = ?', [comment.comment_id]);
  }
  await db.execute('DELETE FROM comment_like WHERE comment_id = ?', [comment.comment_id]);
  await db.execute('UPDATE comment SET is_deleted = 1 WHERE comment_id = ?', [comment.comment_id]);
}

async function like(commentId, userId) {
  await db.execute('INSERT IGNORE INTO comment_like (comment_id, user_id) VALUES (?, ?)', [commentId, userId]);
  await refreshLikeCount(commentId);
}

async function unlike(commentId, userId) {
  await db.execute('DELETE FROM comment_like WHERE comment_id = ? AND user_id = ?', [commentId, userId]);
  await refreshLikeCount(commentId);
}

async function refreshLikeCount(commentId) {
  await db.execute(
    'UPDATE comment SET like_count = (SELECT COUNT(*) FROM comment_like WHERE comment_id = ?) WHERE comment_id = ?',
    [commentId, commentId]
  );
}

async function pinned(commentId, targetType, targetId) {
  await db.execute('UPDATE comment SET is_pinned = 0 WHERE target_type = ? AND target_id = ?', [targetType, targetId]);
  await db.execute('UPDATE comment SET is_pinned = 1 WHERE comment_id = ?', [commentId]);
}

module.exports = { list, count, findById, create, softDelete, like, unlike, pinned };
