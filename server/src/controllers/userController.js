/**
 * 个人中心：资料、昵称（30天冷却）、密码、头像、注销冷静期。
 */
const userModel = require('../models/userModel');
const { hashPassword, verifyPassword } = require('../utils/password');
const { ok, badRequest, unauthorized } = require('../utils/http');
const { validateNickname, optionalString, validatePassword, assert } = require('../utils/validate');
const { USER, DAY_MS } = require('../utils/constants');
const { cooldownText, remainingMs, humanizeRemaining } = require('../utils/time');
const { toDate } = require('../utils/datetime');
const { mapUser } = require('../utils/mappers');
const { processImage } = require('../utils/uploadService');
const { findUserById } = require('../middlewares/auth');

function parseTags(value) {
  if (!value) return [];
  try { return JSON.parse(value); } catch { return []; }
}

function buildProfile(user) {
  const cooldown = cooldownText(user.nickname_modify_time, USER.NICKNAME_COOLDOWN_DAYS, '修改昵称');
  let deactivate = null;
  if (user.delete_status === USER.DELETE_STATUS.PENDING && user.delete_time) {
    const ms = remainingMs(user.delete_time, USER.DELETE_COOLDOWN_DAYS);
    const start = toDate(user.delete_time);
    const deadline = start ? new Date(start.getTime() + USER.DELETE_COOLDOWN_DAYS * DAY_MS) : null;
    deactivate = {
      pending: true,
      remainingMs: ms,
      remainingText: humanizeRemaining(ms),
      deadline: deadline ? deadline.toISOString() : null,
    };
  }
  return {
    ...mapUser(user),
    creatorTags: parseTags(user.creator_tags),
    allowQuiz: Number(user.allow_quiz) !== 0,
    quizNotify: Number(user.quiz_notify) !== 0,
    nicknameCooldown: cooldown,
    tagCooldown: cooldownText(user.creator_tags_updated_at, USER.TAG_COOLDOWN_DAYS, '修改创作标签'),
    deactivate,
  };
}

/** 当前登录用户完整资料 */
async function getMe(req, res) {
  const user = await findUserById(req.user.user_id);
  return ok(res, buildProfile(user));
}

/** 修改昵称：30 天冷却 */
async function updateNickname(req, res) {
  const nickname = validateNickname(req.body.nickname);
  if (nickname === req.user.nickname) return ok(res, buildProfile(req.user), '昵称未发生变化');

  const check = cooldownText(req.user.nickname_modify_time, USER.NICKNAME_COOLDOWN_DAYS, '修改昵称');
  if (!check.allowed) {
    throw badRequest(`昵称每 ${USER.NICKNAME_COOLDOWN_DAYS} 天只能修改一次，${check.text}`);
  }

  await userModel.updateNickname(req.user.user_id, nickname);
  const user = await findUserById(req.user.user_id);
  return ok(res, buildProfile(user), '昵称修改成功');
}

/** 修改密码：校验原密码，成功后旧 token 自动失效 */
async function updatePassword(req, res) {
  const oldPassword = String(req.body.oldPassword || '');
  const newPassword = validatePassword(req.body.newPassword);
  assert(oldPassword, '请输入原密码');
  assert(oldPassword !== newPassword, '新密码不能与原密码相同');

  const user = await findUserById(req.user.user_id);
  const matched = await verifyPassword(oldPassword, user.password);
  if (!matched) throw badRequest('原密码不正确');

  await userModel.updatePassword(user.user_id, await hashPassword(newPassword));
  return ok(res, null, '密码修改成功，请重新登录');
}

/** 修改个人简介（头像走单独上传接口） */
async function updateProfile(req, res) {
  const bio = optionalString(req.body.bio, '个人简介', { max: USER.BIO_MAX });
  await userModel.updateProfile(req.user.user_id, { bio });
  const user = await findUserById(req.user.user_id);
  return ok(res, buildProfile(user), '资料已更新');
}

/** 更新创作者标签：最多 3 个，每个不超过 8 个字 */
async function updateTags(req, res) {
  const input = Array.isArray(req.body.tags) ? req.body.tags : [];
  const tags = [...new Set(input.map((item) => String(item).trim()).filter(Boolean))];
  if (tags.length > 3) throw badRequest('最多设置 3 个创作标签');
  for (const tag of tags) {
    if (tag.length > 8) throw badRequest('单个标签最多 8 个字');
    await require('../services/sensitiveService').assertSafe(tag, { scene: 'profile_tag', userId: req.user.user_id, ip: req.ip });
  }
  const current = parseTags(req.user.creator_tags);
  if (JSON.stringify(tags) === JSON.stringify(current)) {
    return ok(res, buildProfile(req.user), '创作标签未发生变化');
  }
  const check = cooldownText(req.user.creator_tags_updated_at, USER.TAG_COOLDOWN_DAYS, '修改创作标签');
  if (!check.allowed) throw badRequest(`创作标签每 ${USER.TAG_COOLDOWN_DAYS} 天只能修改一次，${check.text}`);
  await userModel.updateTags(req.user.user_id, tags);
  const user = await findUserById(req.user.user_id);
  return ok(res, buildProfile(user), '创作标签已更新');
}

async function updateQuizNotify(req, res) {
  assert(typeof req.body.enabled === 'boolean' || [0, 1].includes(Number(req.body.enabled)), '通知开关不正确');
  const enabled = req.body.enabled === true || Number(req.body.enabled) === 1;
  await userModel.setQuizNotify(req.user.user_id, enabled);
  return ok(res, { quizNotify: enabled }, enabled ? '答对通知已开启' : '答对通知已关闭');
}

/** 上传头像 */
async function uploadAvatarHandler(req, res) {
  if (!req.file) throw badRequest('请选择头像文件');
  let result;
  try {
    result = await processImage(req.file, 'avatar');
  } catch (err) {
    throw err;
  }
  await userModel.updateProfile(req.user.user_id, { avatar: result.url });
  const user = await findUserById(req.user.user_id);
  return ok(res, buildProfile(user), '头像已更新');
}

/** 注销申请：进入 30 天冷静期 */
async function deactivate(req, res) {
  assert(req.body.confirm === true || req.body.confirm === 'true', '请确认注销申请');

  if (req.user.delete_status === USER.DELETE_STATUS.PENDING) {
    const check = cooldownText(req.user.delete_time, USER.DELETE_COOLDOWN_DAYS, '注销');
    throw badRequest(`账号已在注销冷静期，${check.text}`);
  }

  await userModel.requestDeactivate(req.user.user_id);
  const user = await findUserById(req.user.user_id);
  return ok(res, buildProfile(user), `注销申请已提交，${USER.DELETE_COOLDOWN_DAYS} 天内登录可自动撤销`);
}

/** 主动撤销注销申请 */
async function cancelDeactivateHandler(req, res) {
  if (req.user.delete_status !== USER.DELETE_STATUS.PENDING) throw badRequest('当前账号不在注销冷静期');
  await userModel.cancelDeactivate(req.user.user_id);
  const user = await findUserById(req.user.user_id);
  return ok(res, buildProfile(user), '已撤销注销申请');
}


/** 导出本人数据：账号信息、作品、评论、私信，JSON 由前端下载 */
async function exportData(req, res) {
  const db = require('../config/db');
  const userId = Number(req.user.user_id);
  const [users, demos, comments, messages, playlists, collections, notes] = await Promise.all([
    db.query('SELECT user_id, username, nickname, phone, bio, creator_tags, created_at FROM `user` WHERE user_id = ? LIMIT 1', [userId]),
    db.query(
      `SELECT demo_id, title, description, lyrics, category, is_public, created_at, updated_at
       FROM music_demo WHERE user_id = ? AND is_deleted = 0 ORDER BY demo_id DESC LIMIT 5000`,
      [userId]
    ),
    db.query(
      `SELECT comment_id, target_type, target_id, content, created_at
       FROM comment WHERE user_id = ? ORDER BY comment_id DESC LIMIT 5000`,
      [userId]
    ),
    db.query(
      `SELECT message_id, from_user_id, to_user_id, message_type, content, created_at
       FROM private_message WHERE from_user_id = ? OR to_user_id = ? ORDER BY message_id DESC LIMIT 5000`,
      [userId, userId]
    ),
    db.query('SELECT playlist_id, title, description, is_public, created_at FROM playlist WHERE user_id = ? AND is_deleted = 0', [userId]),
    db.query('SELECT collection_id, title, description, is_public, created_at FROM work_collection WHERE user_id = ? AND deleted_at IS NULL', [userId]),
    db.query('SELECT demo_id, content, updated_at FROM collection_notes WHERE user_id = ? ORDER BY updated_at DESC LIMIT 5000', [userId]),
  ]);
  const user = users[0] || {};
  return ok(res, {
    exportedAt: new Date().toISOString(),
    account: {
      userId: user.user_id,
      username: user.username,
      nickname: user.nickname,
      phone: user.phone,
      bio: user.bio,
      creatorTags: parseTags(user.creator_tags),
      createdAt: user.created_at,
    },
    demos,
    comments,
    messages,
    playlists,
    collections,
    collectionNotes: notes,
  }, '数据已导出');
}

module.exports = {
  getMe,
  updateNickname,
  updatePassword,
  updateProfile,
  updateTags,
  updateQuizNotify,
  uploadAvatarHandler,
  exportData,
  deactivate,
  cancelDeactivateHandler,
  buildProfile,
};
