/**
 * 兴趣社群数据访问层。
 */
const db = require('../config/db');

async function create(data) {
  const result = await db.execute(
    `INSERT INTO community (owner_id, name, community_no, description, cover_url, announcement, join_mode, join_password_hash, is_public)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.ownerId,
      data.name,
      data.communityNo,
      data.description || null,
      data.coverUrl || null,
      data.announcement || null,
      data.joinMode,
      data.joinPasswordHash || null,
      data.isPublic,
    ]
  );
  return result.insertId;
}

async function findById(communityId) {
  const rows = await db.query('SELECT * FROM community WHERE community_id = ? LIMIT 1', [communityId]);
  return rows[0] || null;
}

async function findByNo(communityNo) {
  const rows = await db.query('SELECT * FROM community WHERE community_no = ? LIMIT 1', [communityNo]);
  return rows[0] || null;
}

async function listPublic({ keyword = '', pageSize, offset }) {
  const where = ['is_public = 1', 'status = 0'];
  const params = [];
  if (keyword) {
    where.push('(name LIKE ? OR community_no = ?)');
    params.push(`%${keyword}%`, keyword);
  }
  return db.query(
    `SELECT * FROM community WHERE ${where.join(' AND ')} ORDER BY created_at DESC, community_id ASC LIMIT ? OFFSET ?`,
    [...params, pageSize, offset]
  );
}

async function countPublic({ keyword = '' } = {}) {
  const where = ['is_public = 1', 'status = 0'];
  const params = [];
  if (keyword) {
    where.push('(name LIKE ? OR community_no = ?)');
    params.push(`%${keyword}%`, keyword);
  }
  const rows = await db.query(`SELECT COUNT(*) AS total FROM community WHERE ${where.join(' AND ')}`, params);
  return Number(rows[0].total);
}

async function update(communityId, data) {
  const fields = [];
  const params = [];
  for (const [key, value] of Object.entries(data)) {
    fields.push(`\`${key}\` = ?`);
    params.push(value);
  }
  if (!fields.length) return;
  params.push(communityId);
  await db.execute(`UPDATE community SET ${fields.join(', ')} WHERE community_id = ?`, params);
}

async function membership(communityId, userId) {
  const rows = await db.query('SELECT * FROM community_member WHERE community_id = ? AND user_id = ? LIMIT 1', [
    communityId,
    userId,
  ]);
  return rows[0] || null;
}

async function addMember(communityId, userId, role = 3) {
  const result = await db.execute(
    'INSERT IGNORE INTO community_member (community_id, user_id, role, status) VALUES (?, ?, ?, 1)',
    [communityId, userId, role]
  );
  await refreshCounts(communityId);
  return result.affectedRows > 0;
}

async function removeMember(communityId, userId) {
  await db.execute('DELETE FROM community_member WHERE community_id = ? AND user_id = ?', [communityId, userId]);
  await refreshCounts(communityId);
}

async function refreshCounts(communityId) {
  await db.execute(
    `UPDATE community SET
       member_count = (SELECT COUNT(*) FROM community_member WHERE community_id = ? AND status = 1),
       post_count = (SELECT COUNT(*) FROM community_post WHERE community_id = ? AND is_deleted = 0)
     WHERE community_id = ?`,
    [communityId, communityId, communityId]
  );
}


async function checkinStatus(communityId, userId) {
  const rows = await db.query(
    `SELECT checkin_date, streak FROM community_checkin
     WHERE community_id = ? AND user_id = ? ORDER BY checkin_date DESC LIMIT 1`,
    [communityId, userId]
  );
  const today = await db.query(
    `SELECT streak FROM community_checkin WHERE community_id = ? AND user_id = ? AND checkin_date = CURDATE() LIMIT 1`,
    [communityId, userId]
  );
  const latest = rows[0];
  return {
    checkedInToday: today.length > 0,
    streak: latest ? Number(latest.streak) : 0,
  };
}

async function checkIn(communityId, userId) {
  const today = await db.query(
    `SELECT streak FROM community_checkin WHERE community_id = ? AND user_id = ? AND checkin_date = CURDATE() LIMIT 1`,
    [communityId, userId]
  );
  if (today.length) return { checkedInToday: true, streak: Number(today[0].streak), justChecked: false };
  const previous = await db.query(
    `SELECT streak FROM community_checkin
     WHERE community_id = ? AND user_id = ? AND checkin_date = DATE_SUB(CURDATE(), INTERVAL 1 DAY) LIMIT 1`,
    [communityId, userId]
  );
  const streak = previous.length ? Number(previous[0].streak) + 1 : 1;
  await db.execute(
    'INSERT INTO community_checkin (community_id, user_id, checkin_date, streak) VALUES (?, ?, CURDATE(), ?)',
    [communityId, userId, streak]
  );
  return { checkedInToday: true, streak, justChecked: true };
}

async function listMembers(communityId, { pageSize, offset }) {
  return db.query(
    `SELECT m.role, m.status, m.joined_at,
       u.user_id, u.username, u.nickname, u.avatar, u.bio, u.delete_status, u.follow_public, u.created_at
     FROM community_member m JOIN \`user\` u ON u.user_id = m.user_id
     WHERE m.community_id = ? ORDER BY m.role ASC, m.joined_at ASC LIMIT ? OFFSET ?`,
    [communityId, pageSize, offset]
  );
}

async function createApply(communityId, userId, reason) {
  const result = await db.execute(
    'INSERT INTO community_apply (community_id, user_id, reason) VALUES (?, ?, ?)',
    [communityId, userId, reason || null]
  );
  return result.insertId;
}

async function pendingApply(communityId, userId) {
  const rows = await db.query(
    'SELECT * FROM community_apply WHERE community_id = ? AND user_id = ? AND status = 0 LIMIT 1',
    [communityId, userId]
  );
  return rows[0] || null;
}

async function lastRejected(communityId, userId) {
  const rows = await db.query(
    'SELECT * FROM community_apply WHERE community_id = ? AND user_id = ? AND status = 2 ORDER BY apply_id DESC LIMIT 1',
    [communityId, userId]
  );
  return rows[0] || null;
}

async function listApplies(communityId, status, { pageSize, offset }) {
  return db.query(
    `SELECT a.*, u.nickname, u.avatar FROM community_apply a JOIN \`user\` u ON u.user_id = a.user_id
     WHERE a.community_id = ? AND a.status = ? ORDER BY a.created_at ASC LIMIT ? OFFSET ?`,
    [communityId, status, pageSize, offset]
  );
}

async function handleApply(applyId, status, handlerId) {
  await db.execute('UPDATE community_apply SET status = ?, handler_id = ?, handled_at = NOW() WHERE apply_id = ?', [
    status,
    handlerId,
    applyId,
  ]);
}

async function createPost({ communityId, userId, content, images, demoId, commentEnabled }) {
  const result = await db.execute(
    'INSERT INTO community_post (community_id, user_id, content, images, demo_id, comment_enabled) VALUES (?, ?, ?, ?, ?, ?)',
    [communityId, userId, content, images ? JSON.stringify(images) : null, demoId || null, commentEnabled ? 1 : 0]
  );
  await db.execute('UPDATE community SET last_post_at = NOW(), inactive = 0 WHERE community_id = ?', [communityId]);
  await refreshCounts(communityId);
  return result.insertId;
}

async function findPost(postId) {
  const rows = await db.query(
    `SELECT p.*, c.name AS community_name, c.community_no, c.owner_id AS community_owner_id,
       u.nickname, u.avatar, u.delete_status, u.status AS author_status, u.follow_public, u.bio, u.created_at AS user_created_at
     FROM community_post p JOIN community c ON c.community_id = p.community_id
     JOIN \`user\` u ON u.user_id = p.user_id WHERE p.post_id = ? LIMIT 1`,
    [postId]
  );
  return rows[0] || null;
}

async function listPosts(communityId, viewerId, { pageSize, offset, keyword = '', featured = false }) {
  const where = ['p.community_id = ?', 'p.is_deleted = 0'];
  const params = [viewerId, communityId];
  if (keyword) {
    where.push('(p.content LIKE ?)');
    params.push(`%${keyword}%`);
  }
  if (featured) where.push('p.is_featured = 1');
  return db.query(
    `SELECT p.*, u.nickname, u.avatar, u.delete_status, u.status AS author_status, u.follow_public, u.bio, u.created_at AS user_created_at,
       d.title AS demo_title, d.cover_url AS demo_cover, d.user_id AS demo_owner_id,
       d.is_public AS demo_is_public, d.is_deleted AS demo_is_deleted, d.is_blocked AS demo_is_blocked,
       EXISTS(SELECT 1 FROM community_post_like l WHERE l.post_id = p.post_id AND l.user_id = ?) AS liked
     FROM community_post p JOIN \`user\` u ON u.user_id = p.user_id
     LEFT JOIN music_demo d ON d.demo_id = p.demo_id
     WHERE ${where.join(' AND ')}
     ORDER BY ${featured ? 'p.featured_at DESC, ' : 'p.is_pinned DESC, '}p.created_at DESC, p.post_id DESC LIMIT ? OFFSET ?`,
    [...params, pageSize, offset]
  );
}

async function countPosts(communityId, { keyword = '', featured = false } = {}) {
  const where = ['community_id = ?', 'is_deleted = 0'];
  const params = [communityId];
  if (keyword) { where.push('content LIKE ?'); params.push(`%${keyword}%`); }
  if (featured) where.push('is_featured = 1');
  const rows = await db.query(`SELECT COUNT(*) AS total FROM community_post WHERE ${where.join(' AND ')}`, params);
  return Number(rows[0].total);
}

async function updatePost(postId, { content, images }) {
  await db.execute('UPDATE community_post SET content = ?, images = ? WHERE post_id = ?', [
    content,
    images ? JSON.stringify(images) : null,
    postId,
  ]);
}

async function softDeletePost(postId) {
  const post = await findPost(postId);
  await db.execute('UPDATE community_post SET is_deleted = 1 WHERE post_id = ?', [postId]);
  await db.execute('DELETE FROM community_post_like WHERE post_id = ?', [postId]);
  if (post) await refreshCounts(post.community_id);
}

async function setFeatured(postId, featured) {
  await db.execute('UPDATE community_post SET is_featured = ?, featured_at = ? WHERE post_id = ?', [
    featured ? 1 : 0,
    featured ? new Date() : null,
    postId,
  ]);
}

async function setPinned(postId, pinned) {
  await db.execute('UPDATE community_post SET is_pinned = ? WHERE post_id = ?', [pinned ? 1 : 0, postId]);
}

async function countPinned(communityId) {
  const rows = await db.query(
    'SELECT COUNT(*) AS total FROM community_post WHERE community_id = ? AND is_pinned = 1 AND is_deleted = 0',
    [communityId]
  );
  return Number(rows[0].total);
}

async function likePost(postId, userId) {
  const result = await db.execute('INSERT IGNORE INTO community_post_like (post_id, user_id) VALUES (?, ?)', [postId, userId]);
  await refreshLikeCount(postId);
  return result.affectedRows > 0;
}

async function unlikePost(postId, userId) {
  await db.execute('DELETE FROM community_post_like WHERE post_id = ? AND user_id = ?', [postId, userId]);
  await refreshLikeCount(postId);
}

async function refreshLikeCount(postId) {
  await db.execute(
    'UPDATE community_post SET like_count = (SELECT COUNT(*) FROM community_post_like WHERE post_id = ?) WHERE post_id = ?',
    [postId, postId]
  );
}

async function isBlacklisted(communityId, userId) {
  const rows = await db.query('SELECT 1 FROM community_blacklist WHERE community_id = ? AND user_id = ? LIMIT 1', [
    communityId,
    userId,
  ]);
  return rows.length > 0;
}

async function addBlacklist(communityId, userId) {
  await db.execute('INSERT IGNORE INTO community_blacklist (community_id, user_id) VALUES (?, ?)', [communityId, userId]);
}

async function removeBlacklist(communityId, userId) {
  await db.execute('DELETE FROM community_blacklist WHERE community_id = ? AND user_id = ?', [communityId, userId]);
}

async function listBlacklist(communityId) {
  return db.query(
    `SELECT u.user_id, u.username, u.nickname, u.avatar, u.bio, u.delete_status, u.follow_public, u.created_at
     FROM community_blacklist b JOIN \`user\` u ON u.user_id = b.user_id WHERE b.community_id = ?`,
    [communityId]
  );
}

async function transferOwner(communityId, newOwnerId) {
  await db.execute('UPDATE community_member SET role = 3 WHERE community_id = ? AND user_id = ?', [newOwnerId, communityId]);
  await db.execute('UPDATE community_member SET role = 1 WHERE community_id = ? AND user_id = ?', [newOwnerId, communityId]);
  await db.execute('UPDATE community SET owner_id = ? WHERE community_id = ?', [newOwnerId, communityId]);
}

async function oldestAdmin(communityId) {
  const rows = await db.query(
    "SELECT user_id FROM community_member WHERE community_id = ? AND role = 2 AND status = 1 ORDER BY joined_at ASC LIMIT 1",
    [communityId]
  );
  return rows[0] || null;
}

async function requestDissolve(communityId) {
  await db.execute('UPDATE community SET dissolve_status = 1, dissolve_at = NOW() WHERE community_id = ? AND dissolve_status = 0', [communityId]);
}

async function cancelDissolve(communityId) {
  await db.execute('UPDATE community SET dissolve_status = 0, dissolve_at = NULL WHERE community_id = ? AND dissolve_status = 1', [communityId]);
}

async function finalizeDissolves() {
  const rows = await db.query(
    'SELECT community_id, is_public FROM community WHERE dissolve_status = 1 AND dissolve_at < DATE_SUB(NOW(), INTERVAL 7 DAY)'
  );
  let archived = 0;
  let deleted = 0;
  for (const row of rows) {
    if (Number(row.is_public) === 1) {
      await db.execute('UPDATE community SET dissolve_status = 2 WHERE community_id = ?', [row.community_id]);
      archived += 1;
    } else {
      await dissolve(row.community_id);
      deleted += 1;
    }
  }
  return { archived, deleted };
}

async function dissolve(communityId) {
  const next = await db.query('SELECT post_id FROM community_post WHERE community_id = ?', [communityId]);
  const postIds = next.map((row) => row.post_id);
  if (postIds.length) {
    await db.query('DELETE FROM comment WHERE target_type = 2 AND target_id IN (?)', [postIds]);
    await db.query('DELETE FROM community_post_like WHERE post_id IN (?)', [postIds]);
  }
  await db.query('DELETE FROM community_post WHERE community_id = ?', [communityId]);
  await db.query('DELETE FROM community_member WHERE community_id = ?', [communityId]);
  await db.query('DELETE FROM community_blacklist WHERE community_id = ?', [communityId]);
  await db.query('DELETE FROM community_apply WHERE community_id = ?', [communityId]);
  await db.query('DELETE FROM community WHERE community_id = ?', [communityId]);
}

async function myCommunities(userId) {
  return db.query(
    `SELECT c.*, m.role FROM community_member m JOIN community c ON c.community_id = m.community_id
     WHERE m.user_id = ? AND m.status = 1 ORDER BY c.created_at DESC`,
    [userId]
  );
}

async function countOwned(userId) {
  const rows = await db.query('SELECT COUNT(*) AS total FROM community WHERE owner_id = ? AND status = 0 AND dissolve_status = 0', [userId]);
  return Number(rows[0].total);
}

module.exports = {
  create,
  findById,
  findByNo,
  listPublic,
  countPublic,
  update,
  membership,
  addMember,
  removeMember,
  refreshCounts,
  listMembers,
  checkinStatus,
  checkIn,
  createApply,
  pendingApply,
  lastRejected,
  listApplies,
  handleApply,
  createPost,
  findPost,
  listPosts,
  countPosts,
  updatePost,
  softDeletePost,
  setPinned,
  countPinned,
  setFeatured,
  likePost,
  unlikePost,
  isBlacklisted,
  addBlacklist,
  removeBlacklist,
  listBlacklist,
  transferOwner,
  oldestAdmin,
  dissolve,
  requestDissolve,
  cancelDissolve,
  finalizeDissolves,
  myCommunities,
  countOwned,
};
