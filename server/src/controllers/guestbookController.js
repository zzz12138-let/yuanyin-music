/** v0.25 留言板：发布、列表、删除、置顶、开关。 */
const { ok, badRequest, forbidden, notFound } = require('../utils/http');
const { parseId, parsePage, requireString, parseBoolInt, assert } = require('../utils/validate');
const { GUESTBOOK_PAGE_SIZE, GUESTBOOK_MAX_PAGE, GUESTBOOK_CONTENT_MAX, GUESTBOOK_INTERVAL_SEC } = require('../utils/constants');
const { sanitizeText } = require('../utils/sanitize');
const { signMediaUrl } = require('../utils/mediaSign');
const { toIso } = require('../utils/datetime');
const sensitiveService = require('../services/sensitiveService');
const social = require('../services/socialService');
const metrics = require('../services/metricsService');
const guestbookModel = require('../models/guestbookModel');

function map(row) {
  return {
    id: Number(row.id),
    ownerId: Number(row.owner_id),
    author: {
      userId: Number(row.author_id),
      nickname: row.author_nickname || '已注销用户',
      avatar: signMediaUrl(row.author_avatar),
    },
    content: row.content,
    isPinned: Number(row.is_pinned) === 1,
    createdAt: toIso(row.created_at),
  };
}

async function list(req, res) {
  const ownerId = parseId(req.params.id, '创作者ID');
  const owner = await guestbookModel.owner(ownerId);
  if (!owner || Number(owner.delete_status) === 2) throw notFound('创作者不存在');
  const page = Number(req.query.page || 1);
  const pageSize = GUESTBOOK_PAGE_SIZE;
  if (!Number.isInteger(page) || page < 1) throw badRequest('页码不合法');
  if (page > GUESTBOOK_MAX_PAGE) {
    return ok(res, { total: await guestbookModel.count(ownerId), list: [], page, pageSize, enabled: Number(owner.guestbook_enabled) === 1 });
  }
  const offset = (page - 1) * pageSize;
  const [rows, total] = await Promise.all([guestbookModel.list(ownerId, { pageSize, offset }), guestbookModel.count(ownerId)]);
  return ok(res, {
    total,
    page,
    pageSize,
    enabled: Number(owner.guestbook_enabled) === 1,
    isOwner: Number(ownerId) === Number(req.user.user_id),
    list: rows.map(map),
  });
}

async function create(req, res) {
  const ownerId = parseId(req.params.id, '创作者ID');
  const owner = await guestbookModel.owner(ownerId);
  if (!owner || Number(owner.delete_status) === 2) throw notFound('创作者不存在');
  if (Number(ownerId) === Number(req.user.user_id)) throw forbidden('不能给自己的留言板留言');
  if (Number(owner.guestbook_enabled) !== 1) throw forbidden('该创作者暂不接收留言');
  await social.canPublish(req.user.user_id);
  await social.assertNotBlocked(req.user.user_id, ownerId);
  const content = requireString(sanitizeText(req.body.content), '留言', { max: GUESTBOOK_CONTENT_MAX });
  await sensitiveService.assertSafe(content, { scene: 'guestbook', userId: req.user.user_id, ip: req.ip });
  if (await guestbookModel.recentByAuthor(ownerId, req.user.user_id, GUESTBOOK_INTERVAL_SEC)) {
    throw badRequest('留言太快了，稍等一分钟再试试');
  }
  const id = await guestbookModel.create({ ownerId, authorId: req.user.user_id, content });
  await metrics.record('guestbook_create');
  if (content.includes('@')) {
    await social.notify(ownerId, { type: 'guestbook', title: '有人在留言板提到了你', content: content.slice(0, 100), link: `/creator/${ownerId}?guestbook=${id}` });
  }
  const row = await guestbookModel.list(ownerId, { pageSize: 1, offset: 0 });
  return ok(res, { id, item: row[0] ? map(row[0]) : null }, '留言已发布');
}

async function remove(req, res) {
  const id = parseId(req.params.gid, '留言ID');
  const row = await guestbookModel.find(id);
  if (!row || Number(row.status) !== 0) throw notFound('留言不存在');
  if (Number(row.author_id) !== Number(req.user.user_id) && Number(row.owner_id) !== Number(req.user.user_id)) {
    throw forbidden('只能删除自己的留言或自己留言板中的留言');
  }
  await guestbookModel.remove(id);
  return ok(res, null, '留言已删除');
}

async function pin(req, res) {
  const ownerId = parseId(req.params.id, '创作者ID');
  if (Number(ownerId) !== Number(req.user.user_id)) throw forbidden('只能管理自己的留言板');
  const id = parseId(req.body.guestbookId || req.body.id, '留言ID');
  const row = await guestbookModel.find(id);
  if (!row || Number(row.owner_id) !== Number(ownerId) || Number(row.status) !== 0) throw notFound('留言不存在');
  const value = parseBoolInt(req.body.pinned, 1) === 1;
  await guestbookModel.pin(ownerId, id, value);
  return ok(res, { pinned: value }, value ? '留言已置顶' : '已取消置顶');
}

async function toggleSwitch(req, res) {
  const ownerId = parseId(req.params.id, '创作者ID');
  if (Number(ownerId) !== Number(req.user.user_id)) throw forbidden('只能管理自己的留言板');
  const enabled = parseBoolInt(req.body.enabled, 1) === 1;
  await guestbookModel.setEnabled(ownerId, enabled);
  return ok(res, { enabled }, enabled ? '留言板已开启' : '留言板已关闭');
}

module.exports = { list, create, remove, pin, toggleSwitch };
