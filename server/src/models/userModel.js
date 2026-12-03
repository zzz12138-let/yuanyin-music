/**
 * 用户数据访问层。所有 SQL 均为参数化查询。
 */
const db = require('../config/db');
const { USER } = require('../utils/constants');

const BASE_FIELDS =
  'user_id, username, password, phone, nickname, avatar, bio, creator_tags, creator_tags_updated_at, allow_quiz, guestbook_enabled, quiz_notify, user_level, status, is_admin, login_fail_count, login_locked_until, last_login_ip, last_login_at, last_login_device, nickname_modify_time, delete_status, delete_time, created_at, updated_at';

const findById = async (userId) => {
  const rows = await db.query(`SELECT ${BASE_FIELDS} FROM \`user\` WHERE user_id = ? LIMIT 1`, [userId]);
  return rows[0] || null;
};

const findByPhone = async (phone) => {
  const rows = await db.query(`SELECT ${BASE_FIELDS} FROM \`user\` WHERE phone = ? LIMIT 1`, [phone]);
  return rows[0] || null;
};

const findByUsername = async (username) => {
  const rows = await db.query(`SELECT ${BASE_FIELDS} FROM \`user\` WHERE username = ? LIMIT 1`, [username]);
  return rows[0] || null;
};

const isUsernameTaken = async (username) => Boolean(await findByUsername(username));
const isPhoneTaken = async (phone) => Boolean(await findByPhone(phone));

const create = async ({ username, password, phone, nickname }) => {
  const result = await db.execute(
    'INSERT INTO `user` (username, password, phone, nickname) VALUES (?, ?, ?, ?)',
    [username, password, phone, nickname]
  );
  return findById(result.insertId);
};

const updateNickname = async (userId, nickname) => {
  await db.execute('UPDATE `user` SET nickname = ?, nickname_modify_time = NOW() WHERE user_id = ?', [nickname, userId]);
};

const updateProfile = async (userId, { avatar, bio }) => {
  await db.execute('UPDATE `user` SET avatar = COALESCE(?, avatar), bio = COALESCE(?, bio) WHERE user_id = ?', [
    avatar,
    bio,
    userId,
  ]);
};

const setAllowQuiz = async (userId, allowQuiz) => {
  await db.execute('UPDATE `user` SET allow_quiz = ? WHERE user_id = ?', [allowQuiz ? 1 : 0, userId]);
};

const setQuizNotify = async (userId, enabled) => {
  await db.execute('UPDATE `user` SET quiz_notify = ? WHERE user_id = ?', [enabled ? 1 : 0, userId]);
};

const updateTags = async (userId, tags) => {
  await db.execute(
    'UPDATE `user` SET creator_tags = ?, creator_tags_updated_at = NOW() WHERE user_id = ?',
    [tags ? JSON.stringify(tags) : null, userId]
  );
};

const updatePassword = async (userId, password) => {
  await db.execute('UPDATE `user` SET password = ? WHERE user_id = ?', [password, userId]);
};

const requestDeactivate = async (userId) => {
  await db.execute(
    'UPDATE `user` SET delete_status = ?, delete_time = NOW() WHERE user_id = ?',
    [USER.DELETE_STATUS.PENDING, userId]
  );
};

const cancelDeactivate = async (userId) => {
  await db.execute(
    'UPDATE `user` SET delete_status = ?, delete_time = NULL WHERE user_id = ?',
    [USER.DELETE_STATUS.NORMAL, userId]
  );
};

/** 冷静期到期自动注销 */
const finalizeExpiredDeactivations = async (days) => {
  // 使用文本协议查询：MySQL 预处理语句不支持把 INTERVAL 的数值作为占位符
  const result = await db.query(
    `UPDATE \`user\`
     SET delete_status = ?, phone = NULL, password = '', bio = NULL,
         creator_tags = NULL, creator_tags_updated_at = NULL,
         avatar = '/uploads/avatar/default.png', login_fail_count = 0,
         login_locked_until = NULL, last_login_ip = NULL, last_login_at = NULL,
         last_login_device = NULL
     WHERE delete_status = ? AND delete_time IS NOT NULL
       AND delete_time <= DATE_SUB(NOW(), INTERVAL ${Number(days)} DAY)`,
    [USER.DELETE_STATUS.DELETED, USER.DELETE_STATUS.PENDING]
  );
  return result.affectedRows || 0;
};

/* ------------------------------ 管理后台 ------------------------------ */
const buildListFilter = (keyword, status) => {
  const where = ['1 = 1'];
  const params = [];
  if (keyword) {
    where.push('(username LIKE ? OR nickname LIKE ? OR phone LIKE ?)');
    const like = `%${keyword}%`;
    params.push(like, like, like);
  }
  if (status !== null && status !== undefined && status !== '') {
    where.push('status = ?');
    params.push(status);
  }
  return { clause: where.join(' AND '), params };
};

const listForAdmin = async ({ keyword, status, pageSize, offset }) => {
  const { clause, params } = buildListFilter(keyword, status);
  const rows = await db.query(
    `SELECT ${BASE_FIELDS} FROM \`user\` WHERE ${clause} ORDER BY user_id DESC LIMIT ? OFFSET ?`,
    [...params, pageSize, offset]
  );
  return rows;
};

const countForAdmin = async ({ keyword, status }) => {
  const { clause, params } = buildListFilter(keyword, status);
  const rows = await db.query(`SELECT COUNT(*) AS total FROM \`user\` WHERE ${clause}`, params);
  return Number(rows[0].total);
};

/** 公开资料：已注销用户动态替换昵称、头像与简介 */
const findPublicProfile = async (userId) => {
  const rows = await db.query(
    `SELECT user_id, username, is_admin, created_at, delete_status, status, creator_tags, guestbook_enabled,
            CASE WHEN delete_status = ${USER.DELETE_STATUS.DELETED} THEN '${USER.DELETED_NICKNAME}' ELSE nickname END AS display_nickname,
            CASE WHEN delete_status = ${USER.DELETE_STATUS.DELETED} THEN '/uploads/avatar/default.png' ELSE avatar END AS display_avatar,
            CASE WHEN delete_status = ${USER.DELETE_STATUS.DELETED} THEN NULL ELSE bio END AS display_bio
     FROM \`user\` WHERE user_id = ? LIMIT 1`,
    [userId]
  );
  return rows[0] || null;
};

/* ------------------------------ v0.11 登录防护 ------------------------------ */
/** 记录一次密码错误；达到上限则锁定 15 分钟 */
const recordLogin = async (userId, ip, device) => {
  await db.execute(
    'UPDATE `user` SET last_login_ip = ?, last_login_at = NOW(), last_login_device = ? WHERE user_id = ?',
    [String(ip || '').slice(0, 64), String(device || '').slice(0, 20), userId]
  );
};

const recordLoginFailure = async (userId, maxFail, lockMinutes) => {
  await db.query(
    `UPDATE \`user\`
     SET login_fail_count = login_fail_count + 1,
         login_locked_until = CASE
           WHEN login_fail_count >= ? THEN DATE_ADD(NOW(), INTERVAL ${Number(lockMinutes)} MINUTE)
           ELSE login_locked_until
         END
     WHERE user_id = ?`,
    [maxFail, userId]
  );
  const rows = await db.query('SELECT login_fail_count, login_locked_until FROM `user` WHERE user_id = ? LIMIT 1', [userId]);
  return rows[0] || { login_fail_count: 0, login_locked_until: null };
};

const clearLoginFailure = async (userId) => {
  await db.execute('UPDATE `user` SET login_fail_count = 0, login_locked_until = NULL WHERE user_id = ?', [userId]);
};

const setStatus = async (userId, status) => {
  // 封禁时同时把该用户作品设为私密，避免违规内容继续曝光
  await db.execute('UPDATE `user` SET status = ? WHERE user_id = ?', [status, userId]);
  if (status === USER.STATUS.BANNED) {
    await db.execute('UPDATE music_demo SET is_public = 0 WHERE user_id = ? AND is_deleted = 0', [userId]);
  }
};

const adminResetPassword = async (userId, password) => {
  await db.execute('UPDATE `user` SET password = ? WHERE user_id = ?', [password, userId]);
};

module.exports = {
  BASE_FIELDS,
  findById,
  findByPhone,
  findByUsername,
  isUsernameTaken,
  isPhoneTaken,
  create,
  updateNickname,
  updateProfile,
  updatePassword,
  updateTags,
  setAllowQuiz,
  setQuizNotify,
  requestDeactivate,
  cancelDeactivate,
  finalizeExpiredDeactivations,
  findPublicProfile,
  recordLoginFailure,
  recordLogin,
  clearLoginFailure,
  listForAdmin,
  countForAdmin,
  setStatus,
  adminResetPassword,
};
