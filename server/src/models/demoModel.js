/**
 * 作品数据访问层。
 * 作者署名通过 SQL CASE 动态替换「已注销用户」，不批量改库。
 * 列表支持：分类、标题模糊搜索、标签精准匹配、指定用户公开作品。
 */
const db = require('../config/db');
const { USER } = require('../utils/constants');

const DEMO_FIELDS = `d.demo_id, d.user_id, d.title, d.description, d.lyrics, d.category, d.cover_url, d.cover_thumb_url, d.audio_url,
  d.duration, d.file_size, d.play_count, d.like_count, d.collect_count, d.is_public, d.allow_download,
  d.comment_status, d.edit_count, d.current_version, d.is_deleted, d.delete_time, d.share_key, d.share_expire, d.is_featured, d.featured_at, d.created_at, d.updated_at,
  (SELECT dv.audio_url FROM demo_versions dv WHERE dv.demo_id = d.demo_id AND dv.version_no = d.current_version AND dv.is_deleted = 0 LIMIT 1) AS current_audio_url,
  (SELECT dv.duration_sec FROM demo_versions dv WHERE dv.demo_id = d.demo_id AND dv.version_no = d.current_version AND dv.is_deleted = 0 LIMIT 1) AS current_duration`;

const AUTHOR_FIELDS = `CASE WHEN u.delete_status = ${USER.DELETE_STATUS.DELETED} THEN '${USER.DELETED_NICKNAME}' ELSE u.nickname END AS author_nickname,
  CASE WHEN u.delete_status = ${USER.DELETE_STATUS.DELETED} THEN '/uploads/avatar/default.png' ELSE u.avatar END AS author_avatar,
  u.username AS author_username, u.status AS author_status`;

const AVAILABLE_EXPR = '(d.is_deleted = 0 AND d.is_public = 1 AND d.is_blocked = 0) AS is_available';

/* ------------------------------ 查询 ------------------------------ */

function buildPublicFilter({ category = null, keyword = '', tag = '', userId = 0, featured = false } = {}) {
  const where = ['d.is_deleted = 0', 'd.is_public = 1', 'd.is_blocked = 0'];
  const params = [];
  if (userId) {
    where.push('d.user_id = ?');
    params.push(userId);
  }
  if (category) {
    where.push('d.category = ?');
    params.push(category);
  }
  if (keyword) {
    where.push(
      '(d.title LIKE ? OR EXISTS (SELECT 1 FROM `demo_tag` dt JOIN `tag` t ON t.tag_id = dt.tag_id WHERE dt.demo_id = d.demo_id AND t.tag_name LIKE ?))'
    );
    params.push(`%${keyword}%`, `%${String(keyword).trim().toLowerCase()}%`);
  }
  if (featured) where.push('d.is_featured = 1');
  if (tag) {
    where.push(
      'EXISTS (SELECT 1 FROM `demo_tag` dt JOIN `tag` t ON t.tag_id = dt.tag_id WHERE dt.demo_id = d.demo_id AND t.tag_name = ?)'
    );
    params.push(String(tag).trim().toLowerCase());
  }
  return { clause: where.join(' AND '), params };
}

async function listPublic({ category = null, keyword = '', tag = '', userId = 0, featured = false, pageSize, offset }) {
  const { clause, params } = buildPublicFilter({ category, keyword, tag, userId, featured });
  return db.query(
    `SELECT ${DEMO_FIELDS}, ${AUTHOR_FIELDS}, ${AVAILABLE_EXPR}
     FROM music_demo d JOIN \`user\` u ON u.user_id = d.user_id
     WHERE ${clause}
     ORDER BY ${featured ? 'd.featured_at DESC, ' : ''}d.created_at DESC, d.demo_id DESC
     LIMIT ? OFFSET ?`,
    [...params, pageSize, offset]
  );
}

async function listFeed(followerId, { pageSize, offset }) {
  return db.query(
    `SELECT ${DEMO_FIELDS}, ${AUTHOR_FIELDS}, ${AVAILABLE_EXPR}
     FROM music_demo d
     JOIN user_follow f ON f.following_id = d.user_id AND f.follower_id = ?
     JOIN \`user\` u ON u.user_id = d.user_id
     WHERE d.is_deleted = 0 AND d.is_public = 1 AND d.is_blocked = 0
     ORDER BY d.created_at DESC, d.demo_id DESC
     LIMIT ? OFFSET ?`,
    [followerId, pageSize, offset]
  );
}

async function countFeed(followerId) {
  const rows = await db.query(
    `SELECT COUNT(*) AS total FROM music_demo d
     JOIN user_follow f ON f.following_id = d.user_id AND f.follower_id = ?
     WHERE d.is_deleted = 0 AND d.is_public = 1 AND d.is_blocked = 0`,
    [followerId]
  );
  return Number(rows[0].total);
}

async function countPublic({ category = null, keyword = '', tag = '', userId = 0, featured = false } = {}) {
  const { clause, params } = buildPublicFilter({ category, keyword, tag, userId, featured });
  const rows = await db.query(
    `SELECT COUNT(*) AS total FROM music_demo d WHERE ${clause}`,
    params
  );
  return Number(rows[0].total);
}

async function listMine(userId, { pageSize, offset }) {
  return db.query(
    `SELECT ${DEMO_FIELDS}, ${AUTHOR_FIELDS}, ${AVAILABLE_EXPR}
     FROM music_demo d JOIN \`user\` u ON u.user_id = d.user_id
     WHERE d.user_id = ? AND d.is_deleted = 0
     ORDER BY d.created_at DESC, d.demo_id DESC
     LIMIT ? OFFSET ?`,
    [userId, pageSize, offset]
  );
}

async function countMine(userId) {
  const rows = await db.query('SELECT COUNT(*) AS total FROM music_demo WHERE user_id = ? AND is_deleted = 0', [userId]);
  return Number(rows[0].total);
}

async function listRecycle(userId) {
  return db.query(
    `SELECT ${DEMO_FIELDS}, ${AUTHOR_FIELDS}, 0 AS is_available
     FROM music_demo d JOIN \`user\` u ON u.user_id = d.user_id
     WHERE d.user_id = ? AND d.is_deleted = 1
     ORDER BY d.delete_time DESC, d.demo_id DESC`,
    [userId]
  );
}

/** 详情：公开作品任何人可见，私密/回收站作品仅作者本人可见 */
async function findDetail(demoId, viewerId) {
  const rows = await db.query(
    `SELECT ${DEMO_FIELDS}, ${AUTHOR_FIELDS}, ${AVAILABLE_EXPR}, (d.user_id = ?) AS is_owner
     FROM music_demo d JOIN \`user\` u ON u.user_id = d.user_id
     WHERE d.demo_id = ? AND d.is_deleted <> 2 AND ((d.is_public = 1 AND d.is_blocked = 0) OR d.user_id = ?)
     LIMIT 1`,
    [viewerId, demoId, viewerId]
  );
  return rows[0] || null;
}

async function findOwned(demoId, userId) {
  const rows = await db.query(
    'SELECT * FROM music_demo WHERE demo_id = ? AND user_id = ? AND is_deleted = 0 LIMIT 1',
    [demoId, userId]
  );
  return rows[0] || null;
}

async function findAnyOwned(demoId, userId) {
  const rows = await db.query('SELECT * FROM music_demo WHERE demo_id = ? AND user_id = ? LIMIT 1', [demoId, userId]);
  return rows[0] || null;
}

async function listByIds(ids, viewerId) {
  if (!ids.length) return [];
  const placeholders = ids.map(() => '?').join(', ');
  return db.query(
    `SELECT ${DEMO_FIELDS}, ${AVAILABLE_EXPR}, (d.user_id = ?) AS is_owner
     FROM music_demo d
     WHERE d.demo_id IN (${placeholders}) AND d.is_deleted <> 2`,
    [viewerId, ...ids]
  );
}

/* ------------------------------ 写入 ------------------------------ */

async function create(data) {
  const result = await db.execute(
    `INSERT INTO music_demo
     (user_id, title, description, lyrics, category, cover_url, cover_thumb_url, audio_url, duration, file_size, is_public, allow_download)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.userId,
      data.title,
      data.description || null,
      data.lyrics || null,
      data.category,
      data.coverUrl || null,
      data.coverThumbUrl || null,
      data.audioUrl,
      data.duration,
      data.fileSize,
      data.isPublic,
      data.allowDownload,
    ]
  );
  return result.insertId;
}

const EDITABLE_COLUMNS = [
  'title',
  'description',
  'lyrics',
  'category',
  'cover_url',
  'cover_thumb_url',
  'audio_url',
  'duration',
  'file_size',
  'is_public',
  'allow_download',
];

async function update(demoId, fields) {
  const sets = [];
  const params = [];
  for (const column of EDITABLE_COLUMNS) {
    if (fields[column] !== undefined) {
      sets.push(`${column} = ?`);
      params.push(fields[column]);
    }
  }
  if (fields.incrementEdit) sets.push('edit_count = edit_count + 1');
  if (!sets.length) return;
  params.push(demoId);
  await db.execute(`UPDATE music_demo SET ${sets.join(', ')}, updated_at = NOW() WHERE demo_id = ?`, params);
}

async function incrementPlay(demoId) {
  await db.execute('UPDATE music_demo SET play_count = play_count + 1 WHERE demo_id = ?', [demoId]);
}

async function incrementCollect(demoId, delta) {
  await db.execute(
    'UPDATE music_demo SET collect_count = GREATEST(0, CAST(collect_count AS SIGNED) + ?) WHERE demo_id = ?',
    [delta, demoId]
  );
}

async function softDelete(demoId) {
  await db.execute('UPDATE music_demo SET is_deleted = 1, delete_time = NOW() WHERE demo_id = ?', [demoId]);
}

async function restore(demoId) {
  await db.execute('UPDATE music_demo SET is_deleted = 0, delete_time = NULL WHERE demo_id = ?', [demoId]);
}

async function permanentDelete(demoId) {
  await db.execute('DELETE FROM music_demo WHERE demo_id = ?', [demoId]);
}

async function findExpiredDeleted(days) {
  return db.query(
    `SELECT demo_id, audio_url, cover_url FROM music_demo
     WHERE is_deleted = 1 AND delete_time IS NOT NULL AND delete_time <= DATE_SUB(NOW(), INTERVAL ${Number(days)} DAY)`
  );
}

/* ------------------------------ 私密分享 ------------------------------ */

/** 写入 / 更新分享密钥（expireAt 为 null 表示永久有效） */
async function setShare(demoId, shareKey, expireAt) {
  await db.execute('UPDATE music_demo SET share_key = ?, share_expire = ? WHERE demo_id = ?', [
    shareKey,
    expireAt,
    demoId,
  ]);
}

async function clearShare(demoId) {
  await db.execute('UPDATE music_demo SET share_key = NULL, share_expire = NULL WHERE demo_id = ?', [demoId]);
}

async function findByShareKey(shareKey) {
  const rows = await db.query(
    `SELECT ${DEMO_FIELDS}, ${AUTHOR_FIELDS}, ${AVAILABLE_EXPR}
     FROM music_demo d JOIN \`user\` u ON u.user_id = d.user_id
     WHERE d.share_key = ? AND d.is_deleted = 0 AND d.is_blocked = 0 AND (d.share_expire IS NULL OR d.share_expire > NOW())
     LIMIT 1`,
    [shareKey]
  );
  return rows[0] || null;
}

/* ------------------------------ 收藏 ------------------------------ */

async function isCollected(userId, demoId) {
  const rows = await db.query('SELECT id FROM user_collect WHERE user_id = ? AND demo_id = ? LIMIT 1', [userId, demoId]);
  return Boolean(rows[0]);
}

async function addCollect(userId, demoId) {
  const result = await db.execute('INSERT IGNORE INTO user_collect (user_id, demo_id) VALUES (?, ?)', [userId, demoId]);
  return result.affectedRows > 0;
}

async function removeCollect(userId, demoId) {
  const result = await db.execute('DELETE FROM user_collect WHERE user_id = ? AND demo_id = ?', [userId, demoId]);
  return result.affectedRows > 0;
}

async function listCollects(userId, { pageSize, offset }) {
  return db.query(
    `SELECT c.created_at AS collected_at, ${DEMO_FIELDS}, ${AUTHOR_FIELDS},
            (d.is_deleted = 0 AND (d.is_public = 1 OR d.user_id = c.user_id)) AS is_available
     FROM user_collect c
     JOIN music_demo d ON d.demo_id = c.demo_id
     JOIN \`user\` u ON u.user_id = d.user_id
     WHERE c.user_id = ?
     ORDER BY c.created_at DESC, c.id DESC
     LIMIT ? OFFSET ?`,
    [userId, pageSize, offset]
  );
}

async function countCollects(userId) {
  const rows = await db.query('SELECT COUNT(*) AS total FROM user_collect WHERE user_id = ?', [userId]);
  return Number(rows[0].total);
}

/* ------------------------------ 管理后台 ------------------------------ */

function buildAdminFilter({ keyword, status }) {
  const where = ['1 = 1'];
  const params = [];
  if (keyword) {
    where.push('(d.title LIKE ? OR u.nickname LIKE ?)');
    const like = `%${keyword}%`;
    params.push(like, like);
  }
  if (status === 'deleted') where.push('d.is_deleted = 1');
  else if (status === 'public') where.push('d.is_public = 1 AND d.is_deleted = 0');
  else if (status === 'private') where.push('d.is_public = 0 AND d.is_deleted = 0');
  return { clause: where.join(' AND '), params };
}

async function listForAdmin({ keyword, status, pageSize, offset }) {
  const { clause, params } = buildAdminFilter({ keyword, status });
  return db.query(
    `SELECT ${DEMO_FIELDS}, ${AUTHOR_FIELDS}, ${AVAILABLE_EXPR}
     FROM music_demo d JOIN \`user\` u ON u.user_id = d.user_id
     WHERE ${clause}
     ORDER BY d.demo_id DESC
     LIMIT ? OFFSET ?`,
    [...params, pageSize, offset]
  );
}

async function countForAdmin({ keyword, status }) {
  const { clause, params } = buildAdminFilter({ keyword, status });
  const rows = await db.query(
    `SELECT COUNT(*) AS total FROM music_demo d JOIN \`user\` u ON u.user_id = d.user_id WHERE ${clause}`,
    params
  );
  return Number(rows[0].total);
}

async function adminSetFeatured(demoId, featured) {
  await db.execute('UPDATE music_demo SET is_featured = ?, featured_at = ? WHERE demo_id = ?', [
    featured ? 1 : 0,
    featured ? new Date() : null,
    demoId,
  ]);
}

async function adminSetPublic(demoId, isPublic) {
  // 管理员下架与作者私密分开：下架写 is_blocked，恢复后分享链接自动恢复
  await db.execute('UPDATE music_demo SET is_public = ?, is_blocked = ? WHERE demo_id = ?', [
    isPublic,
    isPublic ? 0 : 1,
    demoId,
  ]);
}

module.exports = {
  DEMO_FIELDS,
  AUTHOR_FIELDS,
  listPublic,
  countPublic,
  listFeed,
  countFeed,
  listMine,
  countMine,
  listRecycle,
  findDetail,
  findOwned,
  findAnyOwned,
  listByIds,
  create,
  update,
  incrementPlay,
  incrementCollect,
  softDelete,
  restore,
  permanentDelete,
  findExpiredDeleted,
  setShare,
  clearShare,
  findByShareKey,
  isCollected,
  addCollect,
  removeCollect,
  listCollects,
  countCollects,
  listForAdmin,
  countForAdmin,
  adminSetPublic,
  adminSetFeatured,
};
