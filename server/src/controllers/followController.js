/**
 * 关注、粉丝与关注动态。
 */
const followModel = require('../models/followModel');
const demoModel = require('../models/demoModel');
const social = require('../services/socialService');
const { SOCIAL } = require('../utils/constants');
const { ok, badRequest, forbidden, notFound } = require('../utils/http');
const { parseId, parsePage } = require('../utils/validate');
const { mapDemo } = require('../utils/mappers');

async function targetUser(req) {
  const userId = parseId(req.params.id, '用户ID');
  if (userId === Number(req.user.user_id)) throw badRequest('不能关注自己');
  const rows = await social.publicUser(userId);
  if (!rows) throw notFound('用户不存在');
  return rows;
}

async function follow(req, res) {
  const target = await targetUser(req);
  if (target.deleted) throw notFound('用户不存在');
  await social.assertNotBlocked(req.user.user_id, target.userId);
  const added = await followModel.add(req.user.user_id, target.userId);
  if (added) {
    await social.notify(target.userId, {
      type: 'follow',
      title: '你多了一位关注者',
      content: `${req.user.nickname} 关注了你`,
      link: `/creator/${req.user.user_id}`,
    });
  }
  return ok(res, { following: true }, '已关注');
}

async function unfollow(req, res) {
  const target = await targetUser(req);
  await followModel.remove(req.user.user_id, target.userId);
  return ok(res, { following: false }, '已取消关注');
}

async function status(req, res) {
  const target = await targetUser(req);
  const data = await followModel.status(req.user.user_id, target.userId);
  const counts = await followModel.counts(target.userId);
  return ok(res, { ...data, followingCount: counts.followingCount, followersCount: counts.followersCount });
}

async function stats(req, res) {
  const userId = parseId(req.params.id, '用户ID');
  const counts = await followModel.counts(userId);
  return ok(res, counts);
}

async function listFollowing(req, res) {
  const target = await targetUser(req);
  const rows = await followModel.following(target.userId, parsePage(req.query, SOCIAL.FOLLOW.PAGE_SIZE, 50));
  return ok(res, { list: rows.map(social.toPublicUser), total: rows.length });
}

async function listFollowers(req, res) {
  const target = await targetUser(req);
  const rows = await followModel.followers(target.userId, parsePage(req.query, SOCIAL.FOLLOW.PAGE_SIZE, 50));
  return ok(res, { list: rows.map(social.toPublicUser), total: rows.length });
}

/** 关注列表/粉丝列表隐私：默认仅本人可见，用户可在设置中公开 */
async function assertListVisible(req, targetId) {
  if (Number(req.user.user_id) === Number(targetId)) return;
  const rows = await require('../config/db').query('SELECT follow_public FROM `user` WHERE user_id = ? LIMIT 1', [targetId]);
  if (!rows[0] || Number(rows[0].follow_public) !== 1) throw forbidden('对方的关注关系未公开');
}

async function followingList(req, res) {
  const target = await targetUser(req);
  await assertListVisible(req, target.userId);
  const { page, pageSize, offset } = parsePage(req.query, SOCIAL.FOLLOW.PAGE_SIZE, 50);
  const rows = await followModel.following(target.userId, { pageSize, offset });
  return ok(res, { list: rows.map(social.toPublicUser), page, pageSize });
}

async function followerList(req, res) {
  const target = await targetUser(req);
  await assertListVisible(req, target.userId);
  const { page, pageSize, offset } = parsePage(req.query, SOCIAL.FOLLOW.PAGE_SIZE, 50);
  const rows = await followModel.followers(target.userId, { pageSize, offset });
  return ok(res, { list: rows.map(social.toPublicUser), page, pageSize });
}

async function feed(req, res) {
  const { page, pageSize, offset } = parsePage(req.query, 12, 50);
  const [rows, total] = await Promise.all([
    demoModel.listFeed(req.user.user_id, { pageSize, offset }),
    demoModel.countFeed(req.user.user_id),
  ]);
  return ok(res, { list: rows.map(mapDemo), total, page, pageSize });
}

module.exports = { follow, unfollow, status, stats, followingList, followerList, feed };
