/**
 * 私信与陌生人拦截。
 */
const messageModel = require('../models/messageModel');
const followModel = require('../models/followModel');
const social = require('../services/socialService');
const notificationModel = require('../models/notificationModel');
const { SOCIAL } = require('../utils/constants');
const { ok, badRequest, forbidden, notFound } = require('../utils/http');
const { parseId, parsePage, assert, optionalString } = require('../utils/validate');
const db = require('../config/db');

async function targetUser(targetId) {
  const user = await social.publicUser(targetId);
  if (!user) throw notFound('用户不存在');
  return user;
}

async function assertRef(type, refId) {
  if (!refId) return;
  if (type === SOCIAL.MESSAGE.TYPE.DEMO) {
    const rows = await db.query('SELECT 1 FROM music_demo WHERE demo_id = ? AND is_deleted = 0 LIMIT 1', [refId]);
    if (!rows.length) throw notFound('作品不存在');
  } else if (type === SOCIAL.MESSAGE.TYPE.PLAYLIST) {
    const rows = await db.query('SELECT 1 FROM playlist WHERE playlist_id = ? AND is_deleted = 0 LIMIT 1', [refId]);
    if (!rows.length) throw notFound('歌单不存在');
  } else if (type === SOCIAL.MESSAGE.TYPE.COMMUNITY) {
    const rows = await db.query('SELECT 1 FROM community WHERE community_id = ? LIMIT 1', [refId]);
    if (!rows.length) throw notFound('社群不存在');
  } else if (type === SOCIAL.MESSAGE.TYPE.RECRUIT) {
    const rows = await db.query('SELECT 1 FROM recruit_post WHERE recruit_id = ? AND is_deleted = 0 LIMIT 1', [refId]);
    if (!rows.length) throw notFound('招募不存在');
  }
}

async function send(req, res) {
  const toUserId = parseId(req.body.toUserId, '收件人');
  if (toUserId === Number(req.user.user_id)) throw badRequest('不能给自己发私信');
  const target = await targetUser(toUserId);
  if (target.deleted) throw notFound('用户不存在');

  const content = optionalString(req.body.content, '私信内容', { max: SOCIAL.MESSAGE.CONTENT_MAX }) || '';
  let messageType = Number(req.body.type) || SOCIAL.MESSAGE.TYPE.TEXT;
  let refId = req.body.refId ? parseId(req.body.refId) : null;
  // v0.21：直接粘贴站内作品链接时自动转成作品卡片
  if (messageType === SOCIAL.MESSAGE.TYPE.TEXT && !refId && content) {
    const matched = content.match(/(?:\/demo\/|demoId=)(\d+)/i);
    if (matched) {
      messageType = SOCIAL.MESSAGE.TYPE.DEMO;
      refId = Number(matched[1]);
    }
  }
  const tag = req.body.tag ? String(req.body.tag).slice(0, 20) : null;
  assert([1, 2, 3, 4, 5].includes(messageType), '消息类型不正确');
  assert(content || refId, '写点什么再发送吧');
  if (content) {
    await require('../services/sensitiveService').assertSafe(content, { scene: 'message', userId: req.user.user_id, ip: req.ip });
  }
  if (messageType !== SOCIAL.MESSAGE.TYPE.TEXT) await assertRef(messageType, refId);

  // 被拉黑与陌生人拦截都使用同一句普通失败提示，避免暴露拉黑状态
  if (await social.isBlocked(req.user.user_id, toUserId)) throw forbidden('消息发送失败');
  const relation = await followModel.status(req.user.user_id, toUserId);
  const rows = await db.query('SELECT reject_stranger_message FROM `user` WHERE user_id = ? LIMIT 1', [toUserId]);
  if (!relation.mutual && rows[0] && Number(rows[0].reject_stranger_message) === 1) throw forbidden('消息发送失败');

  const messageId = await messageModel.send({
    fromUserId: req.user.user_id,
    toUserId,
    content,
    messageType,
    refId,
    tag,
  });

  // 同一会话只保留一条未读私信提醒，避免通知中心被刷屏
  const link = `/messages?peer=${req.user.user_id}`;
  const existing = await db.query(
    "SELECT 1 FROM notification WHERE user_id = ? AND type = 'message' AND link = ? AND is_read = 0 LIMIT 1",
    [toUserId, link]
  );
  if (!existing.length) {
    await social.notify(toUserId, { type: 'message', title: '收到一条新私信', content: content.slice(0, 60), link });
  }

  return ok(res, { messageId }, '已发送');
}

async function conversations(req, res) {
  const list = await messageModel.conversations(req.user.user_id);
  return ok(res, { list });
}

async function messages(req, res) {
  const peerId = parseId(req.params.userId, '用户ID');
  const { page, pageSize, offset } = parsePage(req.query, SOCIAL.MESSAGE.PAGE_SIZE, 100);
  const list = await messageModel.conversationMessages(req.user.user_id, peerId, { pageSize, offset });
  return ok(res, { list, page, pageSize });
}

async function removeConversation(req, res) {
  const peerId = parseId(req.params.userId, '用户ID');
  await messageModel.deleteConversation(req.user.user_id, peerId);
  return ok(res, null, '会话已删除');
}

async function removeMessage(req, res) {
  const messageId = parseId(req.params.id);
  const message = await messageModel.findById(messageId);
  if (!message) throw notFound('消息不存在');
  if (Number(message.from_user_id) !== Number(req.user.user_id) && Number(message.to_user_id) !== Number(req.user.user_id)) {
    throw forbidden('只能删除自己的消息');
  }
  await messageModel.deleteMessage(req.user.user_id, message);
  return ok(res, null, '消息已删除');
}

async function unread(req, res) {
  return ok(res, { total: await messageModel.unreadTotal(req.user.user_id) });
}

module.exports = { send, conversations, messages, removeConversation, removeMessage, unread };
