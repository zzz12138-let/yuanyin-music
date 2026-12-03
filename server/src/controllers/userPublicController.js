/**
 * 创作者公开主页：公开资料 + 公开作品列表。
 * 已注销用户的署名与头像动态替换，不批量改库。
 */
const userModel = require('../models/userModel');
const demoModel = require('../models/demoModel');
const { ok, notFound } = require('../utils/http');
const { parseId, parsePage, parseCategory } = require('../utils/validate');
const { signMediaUrl } = require('../utils/mediaSign');
const { toIso, daysSince } = require('../utils/datetime');
const { mapDemo } = require('../utils/mappers');
const { DEMO } = require('../utils/constants');
const db = require('../config/db');
const social = require('../services/socialService');

function parseTags(value) {
  if (!value) return [];
  try { return JSON.parse(value); } catch { return []; }
}

async function profile(req, res) {
  const userId = parseId(req.params.id, '用户ID');
  const row = await userModel.findPublicProfile(userId);
  if (!row) throw notFound('用户不存在');

  const demoCount = await demoModel.countPublic({ userId });
  return ok(res, {
    userId: row.user_id,
    username: row.username,
    nickname: row.display_nickname,
    avatar: signMediaUrl(row.display_avatar),
    bio: row.display_bio,
    creatorTags: parseTags(row.creator_tags),
    isAdmin: row.is_admin === 1,
    isDeleted: row.delete_status === 2,
    isBanned: Number(row.status) === 2,
    createdAt: toIso(row.created_at),
    createDays: daysSince(row.created_at),
    demoCount,
    isSelf: row.user_id === req.user.user_id,
    guestbookEnabled: Number(row.guestbook_enabled) === 1,
  });
}

async function search(req, res) {
  const keyword = String(req.query.keyword || '').trim();
  if (!keyword) return ok(res, { list: [] });
  const rows = await db.query(
    `SELECT user_id, username, nickname, avatar, bio, delete_status, follow_public, created_at
     FROM \`user\` WHERE (nickname LIKE ? OR username LIKE ?) AND delete_status <> 2 AND status <> 2
     ORDER BY nickname ASC LIMIT 10`,
    [`%${keyword}%`, `%${keyword}%`]
  );
  return ok(res, { list: rows.map(social.toPublicUser) });
}

async function demos(req, res) {
  const userId = parseId(req.params.id, '用户ID');
  const { page, pageSize, offset } = parsePage(req.query, DEMO.PAGE_SIZE);
  const category = parseCategory(req.query.category);
  const rows = await demoModel.listPublic({ userId, category, pageSize, offset });
  const total = await demoModel.countPublic({ userId, category });
  return ok(res, { total, list: rows.map(mapDemo), page, pageSize });
}

async function dynamics(req, res) {
  const userId = parseId(req.params.id, '用户ID');
  const { page, pageSize } = parsePage(req.query, 20, 50);
  const [demoRows, postRows, recruitRows] = await Promise.all([
    db.query(
      `SELECT demo_id AS id, 'demo' AS type, title, description AS summary, cover_url AS cover,
              duration AS meta, created_at
       FROM music_demo
       WHERE user_id = ? AND is_deleted = 0 AND is_public = 1 AND is_blocked = 0
       ORDER BY created_at DESC LIMIT 100`,
      [userId]
    ),
    db.query(
      `SELECT p.post_id AS id, 'post' AS type, c.name AS title, p.content AS summary,
              c.cover_url AS cover, p.created_at
       FROM community_post p JOIN community c ON c.community_id = p.community_id
       WHERE p.user_id = ? AND p.is_deleted = 0 AND c.is_public = 1 AND c.status = 0 AND c.dissolve_status = 0
       ORDER BY p.created_at DESC LIMIT 100`,
      [userId]
    ),
    db.query(
      `SELECT recruit_id AS id, 'recruit' AS type, title, content AS summary, NULL AS cover,
              status AS meta, created_at
       FROM recruit_post WHERE user_id = ? AND is_deleted = 0 ORDER BY created_at DESC LIMIT 100`,
      [userId]
    ),
  ]);
  const list = [...demoRows, ...postRows, ...recruitRows]
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice((page - 1) * pageSize, page * pageSize)
    .map((row) => ({
      id: row.id,
      type: row.type,
      title: row.title,
      summary: row.summary || '',
      cover: signMediaUrl(row.cover),
      meta: row.meta || null,
      createdAt: toIso(row.created_at),
      target: row.type === 'demo' ? `/demo/${row.id}` : row.type === 'post' ? `/community/post/${row.id}` : `/recruit/${row.id}`,
    }));
  const total = demoRows.length + postRows.length + recruitRows.length;
  return ok(res, { total, list, page, pageSize });
}

module.exports = { profile, demos, dynamics, search };
