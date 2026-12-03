/**
 * 全场景举报提交：作品 / 用户 / 歌单 / 评论 / 社群帖子 / 招募。
 */
const reportModel = require('../models/reportModel');
const demoModel = require('../models/demoModel');
const userModel = require('../models/userModel');
const commentModel = require('../models/commentModel');
const social = require('../services/socialService');
const db = require('../config/db');
const { ok, badRequest, notFound } = require('../utils/http');
const { parseId, parsePage, assert } = require('../utils/validate');

const REASONS = ['色情低俗', '抄袭侵权', '人身攻击', '违法违规', '垃圾广告', '违规内容', '虚假信息', '其他'];

async function resolveTarget(targetType, targetId, viewerId) {
  if (targetType === 1) {
    const demo = await demoModel.findDetail(targetId, viewerId);
    if (!demo) return null;
    return { ownerId: Number(demo.user_id), title: demo.title };
  }
  if (targetType === 2) {
    const user = await userModel.findById(targetId);
    return user ? { ownerId: Number(user.user_id), title: user.nickname } : null;
  }
  if (targetType === 3) {
    const rows = await db.query('SELECT user_id, title FROM playlist WHERE playlist_id = ? AND is_deleted = 0 LIMIT 1', [targetId]);
    return rows[0] ? { ownerId: Number(rows[0].user_id), title: rows[0].title } : null;
  }
  if (targetType === 4) {
    const comment = await commentModel.findById(targetId);
    if (!comment || Number(comment.is_deleted) === 1) return null;
    return { ownerId: Number(comment.user_id), title: String(comment.content).slice(0, 30) };
  }
  if (targetType === 5) {
    const target = await social.getTarget(2, targetId, viewerId);
    return { ownerId: target.ownerId, title: target.title };
  }
  if (targetType === 6) {
    const target = await social.getTarget(3, targetId, viewerId);
    return { ownerId: target.ownerId, title: target.title };
  }
  if (targetType === 7) {
    const rows = await db.query('SELECT owner_id, content FROM creator_guestbook WHERE id = ? AND status = 0 LIMIT 1', [targetId]);
    return rows[0] ? { ownerId: Number(rows[0].owner_id), title: String(rows[0].content).slice(0, 30) } : null;
  }
  if (targetType === 8) {
    const rows = await db.query('SELECT j.demo_id, d.user_id, j.content FROM demo_journals j JOIN music_demo d ON d.demo_id = j.demo_id WHERE j.id = ? LIMIT 1', [targetId]);
    return rows[0] ? { ownerId: Number(rows[0].user_id), title: String(rows[0].content).slice(0, 30) } : null;
  }
  if (targetType === 9) {
    const rows = await db.query('SELECT q.creator_id, q.question FROM creator_quiz q WHERE q.id = ? LIMIT 1', [targetId]);
    return rows[0] ? { ownerId: Number(rows[0].creator_id), title: String(rows[0].question).slice(0, 30) } : null;
  }
  if (targetType === 10) {
    const rows = await db.query('SELECT user_id, COALESCE(note, \'接力片段\') AS note FROM relay_segment WHERE id = ? LIMIT 1', [targetId]);
    return rows[0] ? { ownerId: Number(rows[0].user_id), title: String(rows[0].note).slice(0, 30) } : null;
  }
  if (targetType === 11) {
    const rows = await db.query('SELECT user_id, content FROM ai_generation WHERE id = ? LIMIT 1', [targetId]);
    return rows[0] ? { ownerId: Number(rows[0].user_id), title: String(rows[0].content).slice(0, 30) } : null;
  }
  if (targetType === 12) {
    const rows = await db.query('SELECT c.created_by, q.question FROM challenge_quiz q JOIN challenges c ON c.id = q.challenge_id WHERE q.id = ? LIMIT 1', [targetId]);
    return rows[0] ? { ownerId: Number(rows[0].created_by), title: String(rows[0].question).slice(0, 30) } : null;
  }
  return null;
}

async function create(req, res) {
  const targetType = Number(req.body.targetType);
  assert([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].includes(targetType), '举报对象不正确');

  const targetId = parseId(req.body.targetId);
  const reason = String(req.body.reason || '').trim();
  assert(REASONS.includes(reason), '请选择举报原因');

  const description = String(req.body.description || '').trim();
  assert(description.length <= 300, '补充说明最多 300 字');

  const target = await resolveTarget(targetType, targetId, req.user.user_id);
  if (!target) throw notFound('举报对象不存在或不可见');
  if (target.ownerId === Number(req.user.user_id)) throw badRequest('不用举报自己啦');

  const recent = await reportModel.findRecent(req.user.user_id, targetType, targetId, 24);
  if (recent) throw badRequest('同一内容 24 小时内只能举报一次，请耐心等待处理');

  await reportModel.create({
    reporterId: req.user.user_id,
    targetType,
    targetId,
    reason,
    description,
  });

  return ok(res, null, '收到你的反馈，我们会尽快处理');
}

async function mine(req, res) {
  const { page, pageSize, offset } = parsePage(req.query, 20, 100);
  const [rows, total] = await Promise.all([
    reportModel.listMine(req.user.user_id, { pageSize, offset }),
    reportModel.countMine(req.user.user_id),
  ]);
  return ok(res, { list: rows, total, page, pageSize });
}

module.exports = { create, mine, REASONS };
