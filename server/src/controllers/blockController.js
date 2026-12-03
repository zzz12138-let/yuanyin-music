/**
 * 全站黑名单与隐私设置。
 */
const db = require('../config/db');
const followModel = require('../models/followModel');
const social = require('../services/socialService');
const { ok, badRequest, notFound } = require('../utils/http');
const { parseId, assert } = require('../utils/validate');

async function block(req, res) {
  const targetId = parseId(req.params.id, '用户ID');
  if (targetId === Number(req.user.user_id)) throw badRequest('不能拉黑自己');
  const target = await social.publicUser(targetId);
  if (!target) throw notFound('用户不存在');
  await db.execute('INSERT IGNORE INTO user_blacklist (user_id, blocked_user_id) VALUES (?, ?)', [
    req.user.user_id,
    targetId,
  ]);
  await followModel.removeMutual(req.user.user_id, targetId);
  return ok(res, null, '已加入黑名单');
}

async function unblock(req, res) {
  const targetId = parseId(req.params.id, '用户ID');
  await db.execute('DELETE FROM user_blacklist WHERE user_id = ? AND blocked_user_id = ?', [req.user.user_id, targetId]);
  return ok(res, null, '已移出黑名单');
}

async function list(req, res) {
  const rows = await db.query(
    `SELECT u.user_id, u.username, u.nickname, u.avatar, u.bio, u.delete_status, u.follow_public, u.created_at
     FROM user_blacklist b JOIN \`user\` u ON u.user_id = b.blocked_user_id
     WHERE b.user_id = ? ORDER BY b.created_at DESC`,
    [req.user.user_id]
  );
  return ok(res, { list: rows.map(social.toPublicUser) });
}

async function getPrivacy(req, res) {
  const rows = await db.query('SELECT follow_public, reject_stranger_message FROM `user` WHERE user_id = ? LIMIT 1', [
    req.user.user_id,
  ]);
  return ok(res, {
    followPublic: Number(rows[0]?.follow_public) === 1,
    rejectStrangerMessage: Number(rows[0]?.reject_stranger_message) === 1,
  });
}

async function updatePrivacy(req, res) {
  const followPublic = req.body.followPublic === true || req.body.followPublic === 1 || req.body.followPublic === '1';
  const rejectStrangerMessage =
    req.body.rejectStrangerMessage === true || req.body.rejectStrangerMessage === 1 || req.body.rejectStrangerMessage === '1';
  assert(
    req.body.followPublic !== undefined || req.body.rejectStrangerMessage !== undefined,
    '没有需要更新的设置'
  );
  const rows = await db.query('SELECT follow_public, reject_stranger_message FROM `user` WHERE user_id = ? LIMIT 1', [
    req.user.user_id,
  ]);
  const current = rows[0] || {};
  await db.execute('UPDATE `user` SET follow_public = ?, reject_stranger_message = ? WHERE user_id = ?', [
    req.body.followPublic === undefined ? current.follow_public : followPublic ? 1 : 0,
    req.body.rejectStrangerMessage === undefined ? current.reject_stranger_message : rejectStrangerMessage ? 1 : 0,
    req.user.user_id,
  ]);
  return ok(
    res,
    {
      followPublic: req.body.followPublic === undefined ? Number(current.follow_public) === 1 : followPublic,
      rejectStrangerMessage:
        req.body.rejectStrangerMessage === undefined ? Number(current.reject_stranger_message) === 1 : rejectStrangerMessage,
    },
    '隐私设置已更新'
  );
}

module.exports = { block, unblock, list, getPrivacy, updatePrivacy };
