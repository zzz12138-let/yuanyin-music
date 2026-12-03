/**
 * 通用评论控制器。
 */
const commentModel = require('../models/commentModel');
const social = require('../services/socialService');
const { SOCIAL } = require('../utils/constants');
const { ok, badRequest, forbidden, notFound } = require('../utils/http');
const { parseId, parsePage, assert, requireString } = require('../utils/validate');
const db = require('../config/db');

function targetFromQuery(query) {
  return { type: Number(query.targetType), id: parseId(query.targetId, '目标ID') };
}

async function list(req, res) {
  const { type, id } = targetFromQuery(req.query);
  assert([1, 2, 3].includes(type), '评论目标不正确');
  const target = await social.getTarget(type, id, req.user.user_id);
  const { page, pageSize, offset } = parsePage(req.query, SOCIAL.COMMENT.PAGE_SIZE, 50);
  const sort = req.query.sort === SOCIAL.COMMENT.SORT.LIKE ? SOCIAL.COMMENT.SORT.LIKE : SOCIAL.COMMENT.SORT.TIME;
  const [items, total] = await Promise.all([
    commentModel.list(type, id, req.user.user_id, { sort, pageSize, offset }),
    commentModel.count(type, id),
  ]);
  const map = (item) => ({
    commentId: item.comment_id,
    userId: item.user_id,
    nickname: item.nickname,
    avatar: item.avatar,
    banned: Number(item.user_status) === 2,
    content: item.content,
    parentId: item.parent_id,
    likeCount: item.like_count,
    liked: Boolean(item.liked),
    isPinned: Boolean(item.is_pinned),
    createdAt: item.created_at,
    replies: (item.replies || []).map(map),
  });
  return ok(res, {
    list: items.map(map),
    total,
    page,
    pageSize,
    commentEnabled: target.commentEnabled,
  });
}

async function create(req, res) {
  const type = Number(req.body.targetType);
  assert([1, 2, 3].includes(type), '评论目标不正确');
  const targetId = parseId(req.body.targetId, '目标ID');
  const content = requireString(req.body.content, '评论内容', { min: 1, max: SOCIAL.COMMENT.CONTENT_MAX });
  const parentId = req.body.parentId ? parseId(req.body.parentId, '回复目标') : 0;
  const maxLength = parentId ? SOCIAL.COMMENT.REPLY_CONTENT_MAX : SOCIAL.COMMENT.CONTENT_MAX;
  assert([...content].length <= maxLength, `评论内容不能超过${maxLength}个字符`);

  await social.canPublish(req.user.user_id);
  await require('../services/sensitiveService').assertSafe(content, { scene: 'comment', userId: req.user.user_id, ip: req.ip });
  const target = await social.getTarget(type, targetId, req.user.user_id);
  if (!target.commentEnabled) throw forbidden('这个内容的评论区已关闭');
  await social.assertNotBlocked(req.user.user_id, target.ownerId);

  let parent = null;
  if (parentId) {
    parent = await commentModel.findById(parentId);
    if (!parent || Number(parent.is_deleted) === 1 || Number(parent.target_type) !== type || Number(parent.target_id) !== targetId) {
      throw badRequest('回复的评论不存在');
    }
    if (Number(parent.parent_id) !== 0) throw badRequest('只支持一级回复');
  }

  const commentId = await commentModel.create({
    demoId: type === 1 ? targetId : 0,
    targetType: type,
    targetId,
    userId: req.user.user_id,
    content,
    parentId,
  });

  const baseLink = String(target.link || '').split('#')[0];
  const link = `${baseLink}${baseLink.includes('?') ? '&' : '?'}comment=${commentId}`;
  if (target.ownerId !== req.user.user_id) {
    await social.notify(target.ownerId, {
      type: 'comment',
      title: '你的内容收到了新评论',
      content: content.slice(0, 80),
      link,
    });
  }
  if (parent && Number(parent.user_id) !== Number(req.user.user_id) && Number(parent.user_id) !== target.ownerId) {
    await social.notify(parent.user_id, {
      type: 'comment',
      title: '有人回复了你的评论',
      content: content.slice(0, 80),
      link,
    });
  }

  const mentions = Array.isArray(req.body.mentions) ? [...new Set(req.body.mentions.map(Number))] : [];
  for (const userId of mentions.slice(0, 5)) {
    if (!userId || userId === req.user.user_id) continue;
    if (await social.isBlocked(userId, req.user.user_id)) continue;
    await social.notify(userId, {
      type: 'mention',
      title: '有人在评论里提到了你',
      content: content.slice(0, 80),
      link,
    });
  }

  return ok(res, { commentId }, '评论已发布');
}

async function remove(req, res) {
  const commentId = parseId(req.params.id);
  const comment = await commentModel.findById(commentId);
  if (!comment || Number(comment.is_deleted) === 1) throw notFound('评论不存在');
  const target = await social.getTarget(comment.target_type, comment.target_id, req.user.user_id);
  const isOwner = Number(comment.user_id) === Number(req.user.user_id);
  const isTargetOwner = Number(target.ownerId) === Number(req.user.user_id);
  if (!isOwner && !isTargetOwner) throw forbidden('只能删除自己的评论或自己内容下的评论');
  await commentModel.softDelete(comment);
  return ok(res, null, '评论已删除');
}

async function like(req, res) {
  const commentId = parseId(req.params.id);
  const comment = await commentModel.findById(commentId);
  if (!comment || Number(comment.is_deleted) === 1) throw notFound('评论不存在');
  await commentModel.like(commentId, req.user.user_id);
  if (Number(comment.user_id) !== Number(req.user.user_id)) {
    const target = await social.getTarget(comment.target_type, comment.target_id, req.user.user_id).catch(() => null);
    await social.notify(comment.user_id, {
      type: 'like',
      title: '你的评论被点赞了',
      content: String(comment.content).slice(0, 60),
      link: target?.link || '/',
    });
  }
  return ok(res, null, '已点赞');
}

async function unlike(req, res) {
  const commentId = parseId(req.params.id);
  const comment = await commentModel.findById(commentId);
  if (!comment || Number(comment.is_deleted) === 1) throw notFound('评论不存在');
  await commentModel.unlike(commentId, req.user.user_id);
  return ok(res, null, '已取消点赞');
}

async function pin(req, res) {
  const commentId = parseId(req.params.id);
  const comment = await commentModel.findById(commentId);
  if (!comment || Number(comment.is_deleted) === 1) throw notFound('评论不存在');
  const target = await social.getTarget(comment.target_type, comment.target_id, req.user.user_id);
  await social.assertTargetOwner(target, req.user.user_id);
  if (Number(comment.parent_id) !== 0) throw badRequest('只能置顶主评论');
  const pinned = Number(req.body.pinned) === 1;
  if (pinned) await commentModel.pinned(commentId, comment.target_type, comment.target_id);
  else await db.execute('UPDATE comment SET is_pinned = 0 WHERE comment_id = ?', [commentId]);
  return ok(res, null, pinned ? '已置顶' : '已取消置顶');
}

async function toggle(req, res) {
  const type = Number(req.body.targetType);
  assert([1, 2, 3].includes(type), '目标不正确');
  const targetId = parseId(req.body.targetId, '目标ID');
  const target = await social.getTarget(type, targetId, req.user.user_id);
  await social.assertTargetOwner(target, req.user.user_id);
  const enabled = req.body.enabled === true || req.body.enabled === 1 || req.body.enabled === '1';
  await social.setCommentEnabled(type, targetId, enabled);
  return ok(res, { enabled }, enabled ? '评论区已开启' : '评论区已关闭');
}

module.exports = { list, create, remove, like, unlike, pin, toggle };
