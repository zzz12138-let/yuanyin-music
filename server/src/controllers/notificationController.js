/**
 * 站内通知中心。
 */
const notificationModel = require('../models/notificationModel');
const { SOCIAL } = require('../utils/constants');
const { ok } = require('../utils/http');
const { parseId, parsePage, assert } = require('../utils/validate');

const ALLOWED_TYPES = new Set(Object.values(SOCIAL.NOTIFICATION.TYPE));
// v0.21：消息中心固定 4 类，互动聚合评论/点赞/招募/处罚/举报
const GROUP_TYPES = {
  message: ['message'],
  interaction: ['comment', 'mention', 'like', 'recruit', 'penalty', 'report', 'challenge', 'guestbook', 'quiz', 'relay'],
  follow: ['follow'],
  system: ['system'],
};

async function list(req, res) {
  const { page, pageSize, offset } = parsePage(req.query, SOCIAL.NOTIFICATION.PAGE_SIZE, 50);
  const type = req.query.type ? String(req.query.type) : null;
  const group = req.query.group ? String(req.query.group) : null;
  assert(!type || ALLOWED_TYPES.has(type), '通知分类不正确');
  assert(!group || GROUP_TYPES[group], '通知分类不正确');
  const types = group ? GROUP_TYPES[group] : null;
  const [rows, total] = await Promise.all([
    notificationModel.list(req.user.user_id, { type, types, pageSize, offset }),
    notificationModel.count(req.user.user_id, type, types),
  ]);
  return ok(res, { list: rows, total, page, pageSize });
}

async function unread(req, res) {
  const total = await notificationModel.unreadCount(req.user.user_id);
  return ok(res, { total });
}

async function read(req, res) {
  const id = parseId(req.params.id);
  await notificationModel.markRead(req.user.user_id, id);
  return ok(res, null, '已读');
}

async function readAll(req, res) {
  const type = req.query.type ? String(req.query.type) : null;
  const group = req.query.group ? String(req.query.group) : null;
  assert(!type || ALLOWED_TYPES.has(type), '通知分类不正确');
  assert(!group || GROUP_TYPES[group], '通知分类不正确');
  await notificationModel.markAllRead(req.user.user_id, { type, types: group ? GROUP_TYPES[group] : null });
  return ok(res, null, '已读');
}

module.exports = { list, unread, read, readAll };
