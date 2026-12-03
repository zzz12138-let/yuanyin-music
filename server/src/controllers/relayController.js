/** v0.27 Demo 共创接力：全站/社群发起、报名队列、按顺序提交、无评选无排名。 */
const { ok, badRequest, forbidden, notFound } = require('../utils/http');
const { parseId, requireString, optionalString, assert } = require('../utils/validate');
const { sanitizeText } = require('../utils/sanitize');
const { signMediaUrl } = require('../utils/mediaSign');
const { RELAY_BARS_MAX, RELAY_BARS_DEFAULT, RELAY_NOTE_MAX } = require('../utils/constants');
const { processAudio, safeUnlink } = require('../utils/uploadService');
const { removeUploadByUrl } = require('../utils/fileCleanup');
const { toIso } = require('../utils/datetime');
const sensitiveService = require('../services/sensitiveService');
const social = require('../services/socialService');
const metrics = require('../services/metricsService');
const communityModel = require('../models/communityModel');
const relayModel = require('../models/relayModel');

function parseDate(value, field) {
  const date = new Date(value);
  assert(!Number.isNaN(date.getTime()), `${field}格式不正确`);
  return date;
}

function statusOf(row) {
  return Number(row.status);
}

function mapActivity(row, viewerId, extra = {}) {
  const barsCurrent = Number(row.bars_current || 0);
  const barsTotal = Number(row.bars_total || 0);
  return {
    id: Number(row.id),
    initiatorType: Number(row.initiator_type),
    communityId: row.community_id ? Number(row.community_id) : null,
    communityName: row.community_name || null,
    owner: { userId: Number(row.owner_id), nickname: row.owner_nickname || '' },
    title: row.title,
    intro: row.intro,
    rules: row.rules || '',
    barsTotal,
    barsCurrent,
    progress: barsTotal ? Math.round((barsCurrent / barsTotal) * 100) : 0,
    status: statusOf(row),
    startAt: toIso(row.start_at),
    endAt: toIso(row.end_at),
    segmentCount: Number(row.segment_count || 0),
    participantCount: Number(row.participant_count || 0),
    createdAt: toIso(row.created_at),
    ...extra,
  };
}

function mapSegment(row) {
  return {
    segmentId: Number(row.id),
    barNo: Number(row.bar_no),
    audioUrl: signMediaUrl(row.audio_url),
    duration: Number(row.duration_sec || 0),
    note: row.note || '',
    createdAt: toIso(row.created_at),
    creator: { userId: Number(row.user_id), nickname: row.nickname || '', avatar: signMediaUrl(row.avatar) },
  };
}

async function isCommunityManager(communityId, userId) {
  const member = await communityModel.membership(communityId, userId);
  if (!member) return false;
  if (Number(member.status) !== 1) return false;
  return Number(member.role) <= 2;
}

async function assertVisible(activity, userId) {
  if (Number(activity.initiator_type) === 2) {
    const member = await communityModel.membership(activity.community_id, userId);
    if (!member || Number(member.status) !== 1) throw forbidden('加入社群后才能查看接力');
  }
}

async function list(req, res) {
  const communityId = req.params.id ? parseId(req.params.id, '社群ID') : req.query.communityId ? parseId(req.query.communityId, '社群ID') : null;
  const initiatorType = communityId ? 2 : 1;
  if (communityId) {
    const member = await communityModel.membership(communityId, req.user.user_id);
    if (!member || Number(member.status) !== 1) throw forbidden('加入社群后才能查看接力');
  }
  const rows = await relayModel.list({ initiatorType, communityId, pageSize: 50, offset: 0 });
  return ok(res, {
    scope: initiatorType === 2 ? 'community' : 'global',
    list: rows.map((row) => mapActivity(row, req.user.user_id)),
  });
}

async function detail(req, res) {
  const id = parseId(req.params.id, '接力ID');
  const activity = await relayModel.find(id);
  if (!activity) throw notFound('接力不存在');
  await assertVisible(activity, req.user.user_id);
  const [segments, participants, mine] = await Promise.all([
    relayModel.segments(id),
    relayModel.participants(id),
    relayModel.myParticipant(id, req.user.user_id),
  ]);
  const canManage = Number(activity.initiator_type) === 1
    ? Boolean(req.user.is_admin)
    : await isCommunityManager(activity.community_id, req.user.user_id);
  const nextQueue = Number(activity.bars_current) + 1;
  const myQueue = mine ? Number(mine.queue_no) : null;
  return ok(res, {
    activity: mapActivity(activity, req.user.user_id, {
      canManage,
      joined: Boolean(mine && Number(mine.status) === 1),
      myQueue,
      myTurn: Boolean(mine && Number(mine.status) === 1 && myQueue === nextQueue && Number(activity.status) === 1 && nextQueue <= Number(activity.bars_total)),
      canSubmit: Boolean(mine && Number(mine.status) === 1 && myQueue === nextQueue && Number(activity.status) === 1 && nextQueue <= Number(activity.bars_total)),
    }),
    segments: segments.map(mapSegment),
    participants: participants.map((item) => ({
      userId: Number(item.user_id), nickname: item.nickname, avatar: signMediaUrl(item.avatar),
      queueNo: Number(item.queue_no), submittedBar: item.submitted_bar ? Number(item.submitted_bar) : null,
    })),
  });
}

async function createGlobal(req, res) {
  return create(req, res, { initiatorType: 1, communityId: null });
}

async function createCommunity(req, res) {
  const communityId = parseId(req.params.id, '社群ID');
  const community = await communityModel.findById(communityId);
  if (!community) throw notFound('社群不存在');
  if (Number(community.dissolve_status) > 0) throw forbidden('社群处于只读期');
  if (!(await isCommunityManager(communityId, req.user.user_id))) throw forbidden('仅群主或管理员可以发起社群接力');
  return create(req, res, { initiatorType: 2, communityId });
}

async function create(req, res, { initiatorType, communityId }) {
  const title = requireString(sanitizeText(req.body.title), '接力主题', { max: 100 });
  const intro = requireString(sanitizeText(req.body.intro), '活动说明', { max: 1000 });
  const rules = optionalString(sanitizeText(req.body.rules), '接力规则', { max: 1000 });
  const barsTotal = Number(req.body.barsTotal ?? req.body.bars_total ?? RELAY_BARS_DEFAULT);
  assert(Number.isInteger(barsTotal) && barsTotal >= 2 && barsTotal <= RELAY_BARS_MAX, `总棒数需为 2-${RELAY_BARS_MAX}`);
  const startAt = parseDate(req.body.startAt || new Date(), '开始时间');
  const endAt = parseDate(req.body.endAt, '结束时间');
  assert(endAt > startAt, '结束时间必须晚于开始时间');
  await sensitiveService.assertSafe(`${title} ${intro} ${rules || ''}`, { scene: 'relay', userId: req.user.user_id, ip: req.ip });
  const now = new Date();
  const status = now < startAt ? 0 : now > endAt ? 3 : 1;
  const row = await relayModel.create({
    initiatorType, communityId, ownerId: req.user.user_id, title, intro, rules,
    barsTotal, status, startAt, endAt,
  });
  await metrics.record('relay_create');
  return ok(res, mapActivity(row, req.user.user_id, { canManage: true }), '接力已发起');
}

async function updateStatus(req, res) {
  const id = parseId(req.params.id, '接力ID');
  const activity = await relayModel.find(id);
  if (!activity) throw notFound('接力不存在');
  const canManage = Number(activity.initiator_type) === 1
    ? Boolean(req.user.is_admin)
    : await isCommunityManager(activity.community_id, req.user.user_id);
  if (!canManage) throw forbidden('只有发起人管理员可以切换状态');
  const status = Number(req.body.status);
  assert([0, 1, 2, 3].includes(status), '接力状态不正确');
  await relayModel.updateStatus(id, status);
  await metrics.record('relay_status');
  return ok(res, { id, status }, '接力状态已更新');
}

async function join(req, res) {
  const id = parseId(req.params.id, '接力ID');
  const activity = await relayModel.find(id);
  if (!activity) throw notFound('接力不存在');
  await assertVisible(activity, req.user.user_id);
  if (![0, 1].includes(Number(activity.status)) || new Date(activity.end_at).getTime() < Date.now()) throw badRequest('接力已结束，不能报名');
  if (Number(activity.bars_current) > 0) throw badRequest('接力已经开始，报名下一场吧');
  if (Number(activity.bars_current) >= Number(activity.bars_total)) throw badRequest('接力已满员');
  const mine = await relayModel.myParticipant(id, req.user.user_id);
  if (mine && Number(mine.status) === 1) throw badRequest('你已经报名了');
  if (mine && Number(mine.status) !== 1) throw badRequest('你已被移出这场接力');
  const signup = await relayModel.signup(id, req.user.user_id);
  await metrics.record('relay_join');
  return ok(res, { activityId: id, queueNo: signup.queueNo }, `报名成功，你是第 ${signup.queueNo} 棒`);
}

async function submit(req, res) {
  const id = parseId(req.params.id, '接力ID');
  const file = req.file;
  let audio = null;
  try {
    const activity = await relayModel.find(id);
    if (!activity) throw notFound('接力不存在');
    await assertVisible(activity, req.user.user_id);
    if (Number(activity.status) !== 1) throw badRequest('接力不在进行中');
    if (new Date(activity.end_at).getTime() < Date.now()) throw badRequest('接力已超时');
    const mine = await relayModel.myParticipant(id, req.user.user_id);
    if (!mine || Number(mine.status) !== 1) throw forbidden('先报名才能提交片段');
    const barNo = Number(activity.bars_current) + 1;
    if (Number(mine.queue_no) !== barNo) throw forbidden(Number(mine.queue_no) < barNo ? '这一棒已经过去了，等下一场吧' : '还没轮到你，先听听前面的片段');
    if (barNo > Number(activity.bars_total)) throw badRequest('接力已经完成');
    if (!file) throw badRequest('请上传你的创作片段');
    const note = optionalString(sanitizeText(req.body.note), '片段说明', { max: RELAY_NOTE_MAX });
    if (note) await sensitiveService.assertSafe(note, { scene: 'relay_segment', userId: req.user.user_id, ip: req.ip });
    audio = await processAudio(file, req.user.user_id);
    if (Number(audio.duration) > 90) throw badRequest('单段片段不能超过 90 秒');
    await relayModel.addSegment({ activityId: id, userId: req.user.user_id, barNo, audioUrl: audio.url, durationSec: audio.duration, note });
    if (barNo >= Number(activity.bars_total)) {
      await relayModel.updateStatus(id, 2);
      const owner = await relayModel.find(id);
      if (owner) await social.notify(owner.owner_id, { type: 'relay', title: '接力完成了', content: `《${owner.title}》已经集齐 ${owner.bars_total} 棒`, link: `/relays/${id}` });
    } else {
      const next = await require('../config/db').query('SELECT user_id FROM relay_participant WHERE activity_id = ? AND queue_no = ? AND status = 1 LIMIT 1', [id, barNo + 1]);
      if (next[0]) await social.notify(next[0].user_id, { type: 'relay', title: '轮到你了', content: `《${activity.title}》第 ${barNo + 1} 棒可以提交了`, link: `/relays/${id}` });
    }
    await metrics.record('relay_segment');
    return ok(res, { activityId: id, barNo, audioUrl: signMediaUrl(audio.url) }, `第 ${barNo} 棒已提交`);
  } catch (err) {
    if (audio?.url) removeUploadByUrl(audio.url);
    throw err;
  } finally {
    safeUnlink(file?.path);
  }
}

module.exports = { list, detail, createGlobal, createCommunity, updateStatus, join, submit, statusOf };
