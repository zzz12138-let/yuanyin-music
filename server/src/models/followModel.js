/**
 * 关注关系数据访问层。
 */
const db = require('../config/db');

async function add(followerId, followingId) {
  const result = await db.execute('INSERT IGNORE INTO user_follow (follower_id, following_id) VALUES (?, ?)', [
    followerId,
    followingId,
  ]);
  return result.affectedRows > 0;
}

async function remove(followerId, followingId) {
  await db.execute('DELETE FROM user_follow WHERE follower_id = ? AND following_id = ?', [followerId, followingId]);
}

async function isFollowing(followerId, followingId) {
  const rows = await db.query('SELECT 1 FROM user_follow WHERE follower_id = ? AND following_id = ? LIMIT 1', [
    followerId,
    followingId,
  ]);
  return rows.length > 0;
}

async function status(viewerId, targetId) {
  const rows = await db.query(
    `SELECT
       EXISTS(SELECT 1 FROM user_follow WHERE follower_id = ? AND following_id = ?) AS following,
       EXISTS(SELECT 1 FROM user_follow WHERE follower_id = ? AND following_id = ?) AS followedBy`,
    [viewerId, targetId, targetId, viewerId]
  );
  const row = rows[0] || {};
  return {
    following: Boolean(row.following),
    followedBy: Boolean(row.followedBy),
    mutual: Boolean(row.following) && Boolean(row.followedBy),
  };
}

async function counts(userId) {
  const rows = await db.query(
    `SELECT (SELECT COUNT(*) FROM user_follow WHERE follower_id = ?) AS following,
            (SELECT COUNT(*) FROM user_follow WHERE following_id = ?) AS followers`,
    [userId, userId]
  );
  return { followingCount: Number(rows[0].following), followersCount: Number(rows[0].followers) };
}

async function following(userId, { pageSize, offset }) {
  return db.query(
    `SELECT u.user_id, u.username, u.nickname, u.avatar, u.bio, u.delete_status, u.follow_public, u.created_at
     FROM user_follow f JOIN \`user\` u ON u.user_id = f.following_id
     WHERE f.follower_id = ? ORDER BY f.created_at DESC, f.id DESC LIMIT ? OFFSET ?`,
    [userId, pageSize, offset]
  );
}

async function followers(userId, { pageSize, offset }) {
  return db.query(
    `SELECT u.user_id, u.username, u.nickname, u.avatar, u.bio, u.delete_status, u.follow_public, u.created_at
     FROM user_follow f JOIN \`user\` u ON u.user_id = f.follower_id
     WHERE f.following_id = ? ORDER BY f.created_at DESC, f.id DESC LIMIT ? OFFSET ?`,
    [userId, pageSize, offset]
  );
}

async function removeMutual(a, b) {
  await db.execute(
    'DELETE FROM user_follow WHERE (follower_id = ? AND following_id = ?) OR (follower_id = ? AND following_id = ?)',
    [a, b, b, a]
  );
}

module.exports = { add, remove, isFollowing, status, counts, following, followers, removeMutual };
