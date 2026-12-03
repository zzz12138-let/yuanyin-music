/** v0.25 主题挑战：公开列表/详情/投稿，管理员创建/编辑/精选。 */
const { ok, badRequest, forbidden, notFound } = require('../utils/http');
const { parseId, requireString, assert } = require('../utils/validate');
const { CHALLENGE_FEATURE_MAX, CHALLENGE_ARCHIVE_DAYS, CHALLENGE_NOTIFY_DAYS } = require('../utils/constants');
const { sanitizeText } = require('../utils/sanitize');
const { toIso } = require('../utils/datetime');
const { signMediaUrl } = require('../utils/mediaSign');
const { mapDemo } = require('../utils/mappers');
const sensitiveService = require('../services/sensitiveService');
const social = require('../services/socialService');
const metrics = require('../services/metricsService');
const db = require('../config/db');
const challengeModel = require('../models/challengeModel');
const demoModel = require('../models/demoModel');
const tagModel = require('../models/tagModel');

function parseDate(value, field) {
  const date = new Date(value);
  assert(!Number.isNaN(date.getTime()), `${field}格式不正确`);
  return date;
}
function mapChallenge(row) {
  return {
    id: Number(row.id),
    title: row.title,
    intro: row.intro,
    tagId: Number(row.tag_id),
    tag: row.tag_name || null,
    startAt: toIso(row.start_at),
    endAt: toIso(row.end_at),
    status: Number(row.status),
    entryCount: Number(row.entry_count || 0),
    createdAt: toIso(row.created_at),
  };
}
function mapEntry(row) {
  return {
    ...mapDemo(row),
    entryId: Number(row.entry_id),
    enteredAt: toIso(row.entered_at),
    isFeatured: Number(row.is_featured) === 1,
    isAvailable: Number(row.is_available) === 1 || (Number(row.is_deleted) === 0 && Number(row.is_public) === 1),
  };
}
async function list(req, res) {
  const rows = await challengeModel.list({ pageSize: 50, offset: 0 });
  return ok(res, { list: rows.map(mapChallenge), current: rows.find((row) => Number(row.status) === 1) ? mapChallenge(rows.find((row) => Number(row.status) === 1)) : null });
}
async function detail(req, res) {
  const id = parseId(req.params.id, '活动ID');
  const challenge = await challengeModel.find(id);
  if (!challenge) throw notFound('活动不存在');
  const rows = await challengeModel.entries(id, { pageSize: 100, offset: 0 });
  return ok(res, { challenge: mapChallenge(challenge), list: rows.map(mapEntry), total: await challengeModel.entryCount(id) });
}
async function create(req, res) {
  const title = requireString(sanitizeText(req.body.title), '活动标题', { max: 100 });
  const intro = requireString(sanitizeText(req.body.intro), '活动说明', { max: 1000 });
  const startAt = parseDate(req.body.startAt || req.body.start_at, '开始时间');
  const endAt = parseDate(req.body.endAt || req.body.end_at, '结束时间');
  assert(endAt > startAt, '结束时间必须晚于开始时间');
  const tagName = requireString(sanitizeText(req.body.tag || req.body.tagName || ''), '关联标签', { max: 10 }).toLowerCase();
  await sensitiveService.assertSafe(`${title} ${intro} ${tagName}`, { scene: 'challenge', userId: req.user.user_id, ip: req.ip });
  const tagId = await tagModel.findOrCreate(tagName);
  const now = new Date();
  const status = now < startAt ? 0 : now > endAt ? 2 : 1;
  const id = await challengeModel.create({ title, intro, tagId, startAt, endAt, status, createdBy: req.user.user_id });
  await metrics.record('challenge_create');
  if (status === 1) {
    const users = await challengeModel.creatorsToNotify(CHALLENGE_NOTIFY_DAYS);
    for (const user of users) {
      await social.notify(user.user_id, { type: 'challenge', title: '新的主题创作挑战开始了', content: title, link: `/challenges/${id}` });
    }
  }
  return ok(res, { id, ...mapChallenge(await challengeModel.find(id)) }, '活动已创建');
}
async function update(req, res) {
  const id = parseId(req.params.id, '活动ID');
  const challenge = await challengeModel.find(id);
  if (!challenge) throw notFound('活动不存在');
  const fields = {};
  if (req.body.title !== undefined) fields.title = requireString(sanitizeText(req.body.title), '活动标题', { max: 100 });
  if (req.body.intro !== undefined) fields.intro = requireString(sanitizeText(req.body.intro), '活动说明', { max: 1000 });
  if (req.body.startAt || req.body.start_at) fields.start_at = parseDate(req.body.startAt || req.body.start_at, '开始时间');
  if (req.body.endAt || req.body.end_at) fields.end_at = parseDate(req.body.endAt || req.body.end_at, '结束时间');
  if (req.body.status !== undefined) fields.status = Number(req.body.status);
  await challengeModel.update(id, fields);
  const latest = await challengeModel.find(id);
  if (Number(challenge.status) === 0 && Number(latest.status) === 1) {
    const users = await challengeModel.creatorsToNotify(CHALLENGE_NOTIFY_DAYS);
    for (const user of users) {
      await social.notify(user.user_id, { type: 'challenge', title: '新的主题创作挑战开始了', content: latest.title, link: `/challenges/${id}` });
    }
  }
  if (Number(latest.status) === 2 && Number(challenge.status) !== 2) {
    const users = await challengeModel.entrants(id);
    for (const user of users) {
      await social.notify(user.user_id, { type: 'challenge', title: '主题挑战已结束', content: latest.title, link: `/challenges/${id}` });
    }
  }
  return ok(res, mapChallenge(latest), '活动已更新');
}
async function feature(req, res) {
  const id = parseId(req.params.id, '活动ID');
  const demoId = parseId(req.body.demoId, '作品ID');
  const challenge = await challengeModel.find(id);
  if (!challenge) throw notFound('活动不存在');
  if (Number(challenge.status) !== 2 && Number(challenge.status) !== 3) throw badRequest('活动结束后才能标记精选');
  const value = req.body.featured === undefined ? true : Boolean(Number(req.body.featured) || req.body.featured === true);
  if (value) {
    const entry = await challengeModel.findEntry(id, demoId);
    if (!entry) throw notFound('投稿不存在');
    if (Number(entry.is_featured) !== 1 && (await challengeModel.featuredCount(id)) >= CHALLENGE_FEATURE_MAX) {
      throw badRequest(`每期活动最多精选 ${CHALLENGE_FEATURE_MAX} 个作品`);
    }
  }
  await challengeModel.feature(id, demoId, value);
  if (value) {
    const rows = await db.query('SELECT user_id FROM challenge_entries WHERE challenge_id = ? AND demo_id = ? LIMIT 1', [id, demoId]);
    if (rows[0]) await social.notify(rows[0].user_id, { type: 'challenge', title: '你的作品入选了活动精选', content: challenge.title, link: `/challenges/${id}` });
  }
  await metrics.record('challenge_feature');
  return ok(res, { featured: Boolean(value) }, value ? '已标记编辑精选' : '已取消精选');
}
async function submit(req, res) {
  const id = parseId(req.params.id, '活动ID');
  const demoId = parseId(req.body.demoId, '作品ID');
  const challenge = await challengeModel.find(id);
  if (!challenge) throw notFound('活动不存在');
  if (Number(challenge.status) !== 1) throw badRequest('活动不在投稿中');
  const demo = await demoModel.findOwned(demoId, req.user.user_id);
  if (!demo) throw notFound('作品不存在或无权投稿');
  if (Number(demo.is_public) !== 1 || Number(demo.is_deleted) !== 0) throw badRequest('只有公开作品可以投稿');
  if (await challengeModel.findEntry(id, demoId)) throw badRequest('这部作品已经投过本期活动了');
  const active = await db.query(
    `SELECT 1 FROM challenge_entries e JOIN challenges c ON c.id = e.challenge_id
     WHERE e.demo_id = ? AND c.status = 1 AND c.id <> ? LIMIT 1`,
    [demoId, id]
  );
  if (active.length) throw badRequest('同一作品同一时间只能投稿一个进行中的活动');
  await challengeModel.addEntry(id, demoId, req.user.user_id);
  const tagId = Number(challenge.tag_id);
  try { await db.execute('INSERT IGNORE INTO demo_tag (demo_id, tag_id) VALUES (?, ?)', [demoId, tagId]); } catch { /* 标签已存在 */ }
  await metrics.record('challenge_entry');
  return ok(res, { challengeId: id, demoId }, '投稿成功');
}
module.exports = { list, detail, create, update, feature, submit };
