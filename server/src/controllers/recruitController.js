/**
 * 联合创作招募。
 */
const recruitModel = require('../models/recruitModel');
const messageModel = require('../models/messageModel');
const followModel = require('../models/followModel');
const social = require('../services/socialService');
const { SOCIAL } = require('../utils/constants');
const { ok, badRequest, forbidden, notFound } = require('../utils/http');
const { parseId, parsePage, assert, requireString, optionalString } = require('../utils/validate');
const { signMediaUrl } = require('../utils/mediaSign');
const db = require('../config/db');

function mapRecruit(row) {
  let images = [];
  try {
    images = row.images ? JSON.parse(row.images) : [];
  } catch {
    images = [];
  }
  const deleted = Number(row.delete_status) === 2;
  const stale =
    Number(row.status) === SOCIAL.RECRUIT.STATUS.OPEN &&
    Date.now() - new Date(row.last_active_at).getTime() > SOCIAL.RECRUIT.STALE_DAYS * 24 * 60 * 60 * 1000;
  return {
    recruitId: row.recruit_id,
    userId: row.user_id,
    title: row.title,
    content: row.content,
    images: images.map((url) => signMediaUrl(url)),
    imagePaths: images,
    tags: row.tags ? String(row.tags).split(',').filter(Boolean) : [],
    status: row.status,
    resultDemoId: row.result_demo_id,
    commentEnabled: Number(row.comment_enabled) === 1,
    stale,
    createdAt: row.created_at,
    lastActiveAt: row.last_active_at,
    author: {
      userId: row.user_id,
      nickname: deleted ? '已注销用户' : row.nickname,
      avatar: signMediaUrl(row.avatar),
    },
  };
}

function parseImages(input) {
  if (input === undefined || input === null) return null;
  assert(Array.isArray(input), '配图格式不正确');
  const images = input.slice(0, 9);
  for (const url of images) assert(typeof url === 'string' && url.startsWith('/uploads/'), '配图地址不正确');
  return images;
}

function parseTags(input) {
  const list = Array.isArray(input) ? input : String(input || '').split(',');
  const tags = [...new Set(list.map((item) => String(item).trim()).filter(Boolean))].slice(0, SOCIAL.RECRUIT.TAG_MAX);
  for (const tag of tags) assert(tag.length <= 12, '单个标签最多 12 个字符');
  return tags.join(',') || null;
}

async function list(req, res) {
  const { page, pageSize, offset } = parsePage(req.query, SOCIAL.RECRUIT.PAGE_SIZE, 50);
  const keyword = String(req.query.keyword || '').trim();
  const statusRaw = req.query.status === undefined || req.query.status === '' ? null : Number(req.query.status);
  assert(statusRaw === null || [1, 2, 3].includes(statusRaw), '招募状态不正确');
  const [rows, total] = await Promise.all([
    recruitModel.list({ keyword, status: statusRaw, pageSize, offset }),
    recruitModel.count({ keyword, status: statusRaw }),
  ]);
  return ok(res, { list: rows.map(mapRecruit), total, page, pageSize });
}

async function mine(req, res) {
  const rows = await recruitModel.listMine(req.user.user_id);
  return ok(res, { list: rows.map(mapRecruit) });
}

function mapResult(row) {
  return {
    demoId: row.demo_id,
    title: row.title,
    coverUrl: signMediaUrl(row.cover_url),
    duration: row.duration,
    ownerId: row.user_id,
    available: Number(row.is_public) === 1 && Number(row.is_deleted) === 0 && Number(row.is_blocked) === 0,
    addedAt: row.created_at,
  };
}

async function validateResultDemos(input, userId) {
  assert(Array.isArray(input), '成品作品格式不正确');
  const demoIds = [...new Set(input.map((id) => parseId(id, '成品作品')))].slice(0, 9);
  if (!demoIds.length) return [];
  const placeholders = demoIds.map(() => '?').join(',');
  const rows = await db.query(
    `SELECT demo_id FROM music_demo WHERE demo_id IN (${placeholders}) AND user_id = ? AND is_public = 1 AND is_deleted = 0 AND is_blocked = 0`,
    [...demoIds, userId]
  );
  assert(rows.length === demoIds.length, '只能关联自己的公开作品');
  return demoIds;
}

async function detail(req, res) {
  const recruit = await recruitModel.findById(parseId(req.params.id, '招募ID'));
  if (!recruit || Number(recruit.is_deleted) === 1) throw notFound('招募不存在');
  const resultRows = await recruitModel.listResults(recruit.recruit_id);
  let resultDemo = null;
  if (!resultRows.length && recruit.result_demo_id) {
    const demos = await db.query(
      'SELECT demo_id, title, cover_url, user_id FROM music_demo WHERE demo_id = ? AND is_deleted = 0 LIMIT 1',
      [recruit.result_demo_id]
    );
    if (demos[0]) {
      resultDemo = {
        demoId: demos[0].demo_id,
        title: demos[0].title,
        coverUrl: signMediaUrl(demos[0].cover_url),
        ownerId: demos[0].user_id,
      };
    }
  }
  const ownerDemos = await db.query(
    `SELECT demo_id, title, cover_url, play_count FROM music_demo
     WHERE user_id = ? AND is_public = 1 AND is_deleted = 0 AND is_blocked = 0
     ORDER BY created_at DESC LIMIT 20`,
    [recruit.user_id]
  );
  return ok(res, {
    ...mapRecruit(recruit),
    isOwner: Number(recruit.user_id) === Number(req.user.user_id),
    resultDemo,
    results: resultRows.map(mapResult),
    ownerDemos: ownerDemos.map((item) => ({
      demoId: item.demo_id,
      title: item.title,
      coverUrl: signMediaUrl(item.cover_url),
      playCount: item.play_count,
    })),
  });
}

async function create(req, res) {
  await social.canPublish(req.user.user_id);
  const title = requireString(req.body.title, '招募标题', { min: 2, max: SOCIAL.RECRUIT.TITLE_MAX });
  const content = requireString(req.body.content, '招募内容', { min: 1, max: SOCIAL.RECRUIT.CONTENT_MAX });
  await require('../services/sensitiveService').assertSafe(`${title} ${content}`, { scene: 'recruit', userId: req.user.user_id, ip: req.ip });
  const images = parseImages(req.body.images);
  const tags = parseTags(req.body.tags);
  const commentEnabled = req.body.commentEnabled === false || Number(req.body.commentEnabled) === 0 ? 0 : 1;
  const recruitId = await recruitModel.create({
    userId: req.user.user_id,
    title,
    content,
    images,
    tags,
    commentEnabled,
  });
  return ok(res, { recruitId }, '招募已发布');
}

async function update(req, res) {
  const recruit = await recruitModel.findById(parseId(req.params.id, '招募ID'));
  if (!recruit || Number(recruit.is_deleted) === 1) throw notFound('招募不存在');
  if (Number(recruit.user_id) !== Number(req.user.user_id)) throw forbidden('只能编辑自己的招募');
  const title = requireString(req.body.title, '招募标题', { min: 2, max: SOCIAL.RECRUIT.TITLE_MAX });
  const content = requireString(req.body.content, '招募内容', { min: 1, max: SOCIAL.RECRUIT.CONTENT_MAX });
  await require('../services/sensitiveService').assertSafe(`${title} ${content}`, { scene: 'recruit', userId: req.user.user_id, ip: req.ip });
  const images = parseImages(req.body.images);
  const tags = parseTags(req.body.tags);
  await recruitModel.update(recruit.recruit_id, { title, content, images, tags });
  if (req.body.resultDemoIds !== undefined && Number(recruit.status) === SOCIAL.RECRUIT.STATUS.FINISHED) {
    const demoIds = await validateResultDemos(req.body.resultDemoIds, req.user.user_id);
    await recruitModel.syncResults(recruit.recruit_id, demoIds);
    await db.execute('UPDATE recruit_post SET result_demo_id = ? WHERE recruit_id = ?', [demoIds[0] || null, recruit.recruit_id]);
  }
  return ok(res, null, '招募已更新');
}

async function remove(req, res) {
  const recruit = await recruitModel.findById(parseId(req.params.id, '招募ID'));
  if (!recruit || Number(recruit.is_deleted) === 1) throw notFound('招募不存在');
  if (Number(recruit.user_id) !== Number(req.user.user_id)) throw forbidden('只能删除自己的招募');
  await recruitModel.softDelete(recruit.recruit_id);
  return ok(res, null, '招募已删除');
}

async function setStatus(req, res) {
  const recruit = await recruitModel.findById(parseId(req.params.id, '招募ID'));
  if (!recruit || Number(recruit.is_deleted) === 1) throw notFound('招募不存在');
  if (Number(recruit.user_id) !== Number(req.user.user_id)) throw forbidden('只能管理自己的招募');
  const status = Number(req.body.status);
  assert([1, 2, 3].includes(status), '招募状态不正确');
  let resultDemoId = null;
  let resultDemoIds = null;
  if (status === SOCIAL.RECRUIT.STATUS.FINISHED && req.body.resultDemoIds !== undefined) {
    resultDemoIds = await validateResultDemos(req.body.resultDemoIds, req.user.user_id);
    resultDemoId = resultDemoIds[0] || null;
  } else if (status === SOCIAL.RECRUIT.STATUS.FINISHED && req.body.resultDemoId) {
    resultDemoId = parseId(req.body.resultDemoId, '成品作品');
    const rows = await db.query('SELECT 1 FROM music_demo WHERE demo_id = ? AND user_id = ? AND is_public = 1 AND is_deleted = 0 LIMIT 1', [
      resultDemoId,
      req.user.user_id,
    ]);
    if (!rows.length) throw badRequest('只能关联自己的公开作品');
    resultDemoIds = [resultDemoId];
  }
  await recruitModel.setStatus(recruit.recruit_id, status, resultDemoId);
  if (resultDemoIds) await recruitModel.syncResults(recruit.recruit_id, resultDemoIds);
  const text = status === 1 ? '已重新开放招募' : status === 2 ? '已标记为招满' : '已标记为完结';
  return ok(res, null, text);
}

async function setResults(req, res) {
  const recruit = await recruitModel.findById(parseId(req.params.id, '招募ID'));
  if (!recruit || Number(recruit.is_deleted) === 1) throw notFound('招募不存在');
  if (Number(recruit.user_id) !== Number(req.user.user_id)) throw forbidden('只能管理自己的招募');
  assert(Number(recruit.status) === SOCIAL.RECRUIT.STATUS.FINISHED, '招募完结后才能关联协作成品');
  const demoIds = await validateResultDemos(req.body.demoIds, req.user.user_id);
  await recruitModel.syncResults(recruit.recruit_id, demoIds);
  await db.execute('UPDATE recruit_post SET result_demo_id = ? WHERE recruit_id = ?', [demoIds[0] || null, recruit.recruit_id]);
  return ok(res, { demoIds }, '协作成品已更新');
}

async function reactivate(req, res) {
  const recruit = await recruitModel.findById(parseId(req.params.id, '招募ID'));
  if (!recruit || Number(recruit.is_deleted) === 1) throw notFound('招募不存在');
  if (Number(recruit.user_id) !== Number(req.user.user_id)) throw forbidden('只能管理自己的招募');
  await recruitModel.reactivate(recruit.recruit_id);
  return ok(res, null, '招募已重新激活');
}

/** 申请合作：跳转私信并自动带上「招募申请」标签 */
async function apply(req, res) {
  const recruit = await recruitModel.findById(parseId(req.params.id, '招募ID'));
  if (!recruit || Number(recruit.is_deleted) === 1) throw notFound('招募不存在');
  if (Number(recruit.status) !== SOCIAL.RECRUIT.STATUS.OPEN) throw badRequest('这个招募已关闭申请');
  if (Number(recruit.user_id) === Number(req.user.user_id)) throw badRequest('不用申请自己的招募');

  if (await social.isBlocked(req.user.user_id, recruit.user_id)) throw forbidden('消息发送失败');
  const relation = await followModel.status(req.user.user_id, recruit.user_id);
  const rows = await db.query('SELECT reject_stranger_message FROM `user` WHERE user_id = ? LIMIT 1', [recruit.user_id]);
  if (!relation.mutual && rows[0] && Number(rows[0].reject_stranger_message) === 1) throw forbidden('消息发送失败');

  const template =
    optionalString(req.body.content, '申请说明', { max: 300 }) ||
    `你好，我在「${recruit.title}」下看到了你的招募，想申请合作。`;
  const messageId = await messageModel.send({
    fromUserId: req.user.user_id,
    toUserId: recruit.user_id,
    content: template,
    messageType: SOCIAL.MESSAGE.TYPE.RECRUIT,
    refId: recruit.recruit_id,
    tag: 'recruit',
  });
  await social.notify(recruit.user_id, {
    type: 'recruit',
    title: '收到一份招募申请',
    content: template.slice(0, 80),
    link: `/messages?peer=${req.user.user_id}`,
  });
  return ok(res, { messageId }, '已发送合作申请');
}

module.exports = { list, mine, detail, create, update, remove, setStatus, setResults, reactivate, apply };
