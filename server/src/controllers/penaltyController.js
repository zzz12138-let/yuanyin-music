/**
 * 四级处罚与申诉。
 */
const bcrypt = require('bcryptjs');
const penaltyModel = require('../models/penaltyModel');
const adminLogModel = require('../models/adminLogModel');
const social = require('../services/socialService');
const { SOCIAL } = require('../utils/constants');
const { ok, badRequest, forbidden, notFound } = require('../utils/http');
const { parseId, parsePage, assert, requireString, optionalString } = require('../utils/validate');
const db = require('../config/db');

const LEVEL = SOCIAL.PENALTY.LEVEL;

async function contentOwner(contentType, contentId) {
  const type = Number(contentType);
  if (type === 1) {
    const rows = await db.query('SELECT user_id FROM music_demo WHERE demo_id = ? LIMIT 1', [contentId]);
    return rows[0] ? Number(rows[0].user_id) : null;
  }
  if (type === 2) {
    const rows = await db.query('SELECT user_id FROM comment WHERE comment_id = ? LIMIT 1', [contentId]);
    return rows[0] ? Number(rows[0].user_id) : null;
  }
  if (type === 3) {
    const rows = await db.query('SELECT user_id FROM community_post WHERE post_id = ? LIMIT 1', [contentId]);
    return rows[0] ? Number(rows[0].user_id) : null;
  }
  if (type === 4) {
    const rows = await db.query('SELECT user_id FROM recruit_post WHERE recruit_id = ? LIMIT 1', [contentId]);
    return rows[0] ? Number(rows[0].user_id) : null;
  }
  return null;
}

async function takeDownContent(contentType, contentId, down) {
  const type = Number(contentType);
  if (type === 1) {
    await db.execute('UPDATE music_demo SET is_public = ?, is_blocked = ? WHERE demo_id = ?', [down ? 0 : 1, down ? 1 : 0, contentId]);
  } else if (type === 2) {
    await db.execute('UPDATE comment SET is_deleted = ? WHERE comment_id = ?', [down ? 1 : 0, contentId]);
  } else if (type === 3) {
    await db.execute('UPDATE community_post SET is_deleted = ? WHERE post_id = ?', [down ? 1 : 0, contentId]);
  } else if (type === 4) {
    await db.execute('UPDATE recruit_post SET is_deleted = ? WHERE recruit_id = ?', [down ? 1 : 0, contentId]);
  }
}

async function create(req, res) {
  const userId = parseId(req.body.userId, '用户ID');
  const level = Number(req.body.level);
  assert([1, 2, 3, 4].includes(level), '处罚等级不正确');
  const reason = requireString(req.body.reason, '处罚原因', { min: 2, max: 255 });

  const users = await db.query('SELECT user_id, nickname, status, is_admin FROM `user` WHERE user_id = ? LIMIT 1', [userId]);
  if (!users[0]) throw notFound('用户不存在');
  if (Number(users[0].is_admin) === 1) throw forbidden('不能处罚管理员');

  let contentType = null;
  let contentId = null;
  let muteDays = null;
  let endAt = null;

  if (level === LEVEL.CONTENT) {
    contentType = Number(req.body.contentType);
    contentId = parseId(req.body.contentId, '内容ID');
    assert([1, 2, 3, 4].includes(contentType), '内容类型不正确');
    const owner = await contentOwner(contentType, contentId);
    if (!owner || owner !== userId) throw badRequest('内容与用户不匹配');
    await takeDownContent(contentType, contentId, true);
  } else if (level === LEVEL.MUTE) {
    muteDays = Number(req.body.muteDays);
    assert(SOCIAL.PENALTY.MUTE_DAYS.includes(muteDays), '禁言时长只支持 3 / 7 / 30 天');
    endAt = new Date(Date.now() + muteDays * 24 * 60 * 60 * 1000);
    await db.execute('UPDATE `user` SET status = 1, mute_until = ? WHERE user_id = ?', [endAt, userId]);
  } else if (level === LEVEL.BAN) {
    await db.execute('UPDATE `user` SET status = 2, mute_until = NULL WHERE user_id = ?', [userId]);
    await db.execute('UPDATE music_demo SET is_public = 0 WHERE user_id = ? AND is_public = 1', [userId]);
  }

  const penaltyId = await penaltyModel.create({
    userId,
    adminId: req.user.user_id,
    level,
    reason,
    contentType,
    contentId,
    muteDays,
    endAt,
  });

  const levelText = level === 1 ? '违规内容已下架' : level === 2 ? '账号收到一次警告' : level === 3 ? `账号被禁言 ${muteDays} 天` : '账号已被永久封禁';
  await social.notify(userId, {
    type: 'penalty',
    title: '账号处罚通知',
    content: `${levelText}：${reason}`,
    link: '/settings',
  });
  await adminLogModel.create({
    adminId: req.user.user_id,
    action: 'penalty_create',
    targetType: 'user',
    targetId: userId,
    detail: JSON.stringify({ penaltyId, level, reason }),
    ip: req.ip,
  });

  return ok(res, { penaltyId }, '处罚已执行');
}

async function list(req, res) {
  const { page, pageSize, offset } = parsePage(req.query, 20, 100);
  const [rows, total] = await Promise.all([penaltyModel.listAdmin({ pageSize, offset }), penaltyModel.countAdmin()]);
  return ok(res, { list: rows, total, page, pageSize });
}

async function mine(req, res) {
  const rows = await penaltyModel.listMine(req.user.user_id);
  const now = Date.now();
  return ok(res, {
    list: rows.map((row) => ({
      ...row,
      resolved:
        Number(row.appeal_status) === 2 ||
        (Number(row.level) === 3 && row.end_at && new Date(row.end_at).getTime() <= now),
    })),
  });
}

async function appeal(req, res) {
  const penaltyId = parseId(req.params.id, '处罚ID');
  const penalty = await penaltyModel.findById(penaltyId);
  if (!penalty || Number(penalty.user_id) !== Number(req.user.user_id)) throw notFound('处罚记录不存在');
  if (await penaltyModel.findAppealByPenalty(penaltyId)) throw badRequest('这条处罚已经提交过申诉');
  const content = requireString(req.body.content, '申诉说明', { min: 10, max: 500 });
  await penaltyModel.createAppeal(penaltyId, req.user.user_id, content);
  await social.notify(req.user.user_id, { type: 'system', title: '申诉已提交', content: '我们会在 3 个工作日内人工复核', link: '/settings' });
  return ok(res, null, '申诉已提交');
}

async function appeals(req, res) {
  const { page, pageSize, offset } = parsePage(req.query, 20, 100);
  const status = req.query.status === undefined ? 0 : Number(req.query.status);
  assert([0, 1, 2].includes(status), '申诉状态不正确');
  const [rows, total] = await Promise.all([
    penaltyModel.listAppeals(status, { pageSize, offset }),
    penaltyModel.countAppeals(status),
  ]);
  return ok(res, { list: rows, total, page, pageSize });
}

async function handleAppeal(req, res) {
  const appealId = parseId(req.params.id, '申诉ID');
  const status = Number(req.body.status);
  assert([1, 2].includes(status), '申诉结果不正确');
  const rows = await db.query('SELECT * FROM appeal WHERE appeal_id = ? LIMIT 1', [appealId]);
  const appeal = rows[0];
  if (!appeal || Number(appeal.status) !== 0) throw notFound('申诉不存在或已处理');

  await penaltyModel.handleAppeal(appealId, status, req.user.user_id);
  if (status === 2) {
    const penalty = await penaltyModel.findById(appeal.penalty_id);
    if (penalty) {
      if (Number(penalty.level) === LEVEL.CONTENT) {
        await takeDownContent(penalty.content_type, penalty.content_id, false);
      } else if (Number(penalty.level) === LEVEL.MUTE || Number(penalty.level) === LEVEL.BAN) {
        await db.execute('UPDATE `user` SET status = 0, mute_until = NULL WHERE user_id = ?', [penalty.user_id]);
      }
    }
    await social.notify(appeal.user_id, {
      type: 'penalty',
      title: '申诉已通过',
      content: '经人工复核，相应处罚已撤销',
      link: '/settings',
    });
  } else {
    await social.notify(appeal.user_id, { type: 'penalty', title: '申诉处理结果', content: '经复核，维持原处罚', link: '/settings' });
  }

  await adminLogModel.create({
    adminId: req.user.user_id,
    action: 'appeal_handle',
    targetType: 'appeal',
    targetId: appealId,
    detail: JSON.stringify({ status }),
    ip: req.ip,
  });
  return ok(res, null, status === 2 ? '已撤销处罚' : '已维持处罚');
}

async function publicAppeal(req, res) {
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');
  if (!username || !password) throw badRequest('请输入用户名和密码');

  const rows = await db.query('SELECT user_id, password, status FROM `user` WHERE username = ? LIMIT 1', [username]);
  const user = rows[0];
  if (!user || !(await bcrypt.compare(password, user.password))) throw badRequest('用户名或密码不正确');

  let penalty = null;
  if (req.body.penaltyId) {
    penalty = await penaltyModel.findById(parseId(req.body.penaltyId, '处罚ID'));
    if (penalty && Number(penalty.user_id) !== Number(user.user_id)) penalty = null;
  } else {
    const list = await db.query('SELECT * FROM penalty WHERE user_id = ? ORDER BY penalty_id DESC LIMIT 1', [user.user_id]);
    penalty = list[0] || null;
  }
  if (!penalty) throw badRequest('没有可申诉的处罚记录');
  if (await penaltyModel.findAppealByPenalty(penalty.penalty_id)) throw badRequest('这条处罚已经提交过申诉');

  const content = requireString(req.body.content, '申诉说明', { min: 10, max: 500 });
  await penaltyModel.createAppeal(penalty.penalty_id, user.user_id, content);
  return ok(res, null, '申诉已提交，我们会在 3 个工作日内人工复核');
}

module.exports = { create, list, mine, appeal, publicAppeal, appeals, handleAppeal };
