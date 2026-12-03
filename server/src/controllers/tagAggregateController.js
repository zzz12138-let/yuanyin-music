/** v0.25 标签四分区聚合：作品/创作者/社群/招募，均按时间倒序。 */
const db = require('../config/db');
const { ok, notFound, badRequest } = require('../utils/http');
const { TAG_AGGREGATE_MIN_DEMOS, TAG_AGGREGATE_PAGE_SIZE } = require('../utils/constants');
const { signMediaUrl } = require('../utils/mediaSign');
const { toIso } = require('../utils/datetime');
const { mapDemo } = require('../utils/mappers');
const metrics = require('../services/metricsService');

function normalize(name) { return String(name || '').trim().toLowerCase(); }
const TYPES = new Set(['demo', 'creator', 'group', 'recruit']);

async function demoCount(tag) {
  const rows = await db.query(
    `SELECT COUNT(*) AS total FROM music_demo d JOIN demo_tag dt ON dt.demo_id = d.demo_id JOIN tag t ON t.tag_id = dt.tag_id
     WHERE t.tag_name = ? AND d.is_deleted = 0 AND d.is_public = 1 AND d.is_blocked = 0`,
    [tag]
  );
  return Number(rows[0].total);
}

async function aggregate(req, res) {
  const tag = normalize(req.params.name);
  if (!tag) throw badRequest('标签不能为空');
  const type = String(req.query.type || 'demo');
  if (!TYPES.has(type)) throw badRequest('聚合类型不正确');
  const page = Math.max(1, Number(req.query.page) || 1);
  const size = Math.min(50, Math.max(1, Number(req.query.size) || TAG_AGGREGATE_PAGE_SIZE));
  const offset = (page - 1) * size;
  const count = await demoCount(tag);
  if (count < TAG_AGGREGATE_MIN_DEMOS) {
    return ok(res, { tag, eligible: false, minDemos: TAG_AGGREGATE_MIN_DEMOS, total: 0, list: [], redirect: `/search?tag=${encodeURIComponent(tag)}` });
  }
  let rows = [];
  let total = 0;
  if (type === 'demo') {
    rows = await db.query(
      `SELECT d.*, u.nickname AS author_nickname, u.avatar AS author_avatar, u.status AS author_status,
       (SELECT dv.audio_url FROM demo_versions dv WHERE dv.demo_id = d.demo_id AND dv.version_no = d.current_version AND dv.is_deleted = 0 LIMIT 1) AS current_audio_url,
       (SELECT dv.duration_sec FROM demo_versions dv WHERE dv.demo_id = d.demo_id AND dv.version_no = d.current_version AND dv.is_deleted = 0 LIMIT 1) AS current_duration,
       0 AS is_available
       FROM music_demo d JOIN \`user\` u ON u.user_id = d.user_id
       WHERE d.is_deleted = 0 AND d.is_public = 1 AND d.is_blocked = 0
         AND EXISTS (SELECT 1 FROM demo_tag dt JOIN tag t ON t.tag_id = dt.tag_id WHERE dt.demo_id = d.demo_id AND t.tag_name = ?)
       ORDER BY d.created_at DESC, d.demo_id DESC LIMIT ? OFFSET ?`,
      [tag, size, offset]
    );
    total = count;
    rows = rows.map(mapDemo);
  } else if (type === 'creator') {
    const countRows = await db.query(
      `SELECT COUNT(DISTINCT d.user_id) AS total FROM music_demo d JOIN demo_tag dt ON dt.demo_id = d.demo_id JOIN tag t ON t.tag_id = dt.tag_id
       WHERE t.tag_name = ? AND d.is_deleted = 0 AND d.is_public = 1 AND d.is_blocked = 0`,
      [tag]
    );
    total = Number(countRows[0].total);
    rows = await db.query(
      `SELECT u.user_id, u.nickname, u.avatar, u.bio, MIN(dt.created_at) AS first_tagged_at,
              COUNT(DISTINCT d.demo_id) AS demo_count
       FROM music_demo d JOIN demo_tag dt ON dt.demo_id = d.demo_id JOIN tag t ON t.tag_id = dt.tag_id
       JOIN \`user\` u ON u.user_id = d.user_id
       WHERE t.tag_name = ? AND d.is_deleted = 0 AND d.is_public = 1 AND d.is_blocked = 0 AND u.status <> 2 AND u.delete_status <> 2
       GROUP BY u.user_id, u.nickname, u.avatar, u.bio
       ORDER BY first_tagged_at DESC, u.user_id DESC LIMIT ? OFFSET ?`,
      [tag, size, offset]
    );
    rows = rows.map((row) => ({
      userId: Number(row.user_id), nickname: row.nickname, avatar: signMediaUrl(row.avatar), bio: row.bio || '',
      demoCount: Number(row.demo_count), firstTaggedAt: toIso(row.first_tagged_at),
    }));
  } else if (type === 'group') {
    const countRows = await db.query(
      `SELECT COUNT(*) AS total FROM community WHERE is_public = 1 AND status = 0 AND dissolve_status = 0
       AND (name LIKE ? OR description LIKE ?)`,
      [`%${tag}%`, `%${tag}%`]
    );
    total = Number(countRows[0].total);
    rows = await db.query(
      `SELECT c.community_id, c.name, c.description, c.cover_url, c.member_count, c.created_at,
              u.nickname AS owner_nickname, u.avatar AS owner_avatar
       FROM community c JOIN \`user\` u ON u.user_id = c.owner_id
       WHERE c.is_public = 1 AND c.status = 0 AND c.dissolve_status = 0
         AND (c.name LIKE ? OR c.description LIKE ?)
       ORDER BY c.created_at DESC LIMIT ? OFFSET ?`,
      [`%${tag}%`, `%${tag}%`, size, offset]
    );
    rows = rows.map((row) => ({
      communityId: Number(row.community_id), name: row.name, description: row.description || '',
      coverUrl: signMediaUrl(row.cover_url), memberCount: Number(row.member_count), createdAt: toIso(row.created_at),
      owner: { nickname: row.owner_nickname, avatar: signMediaUrl(row.owner_avatar) },
    }));
  } else {
    const countRows = await db.query(
      `SELECT COUNT(*) AS total FROM recruit_post WHERE is_deleted = 0 AND status = 1 AND tags LIKE ?`,
      [`%${tag}%`]
    );
    total = Number(countRows[0].total);
    rows = await db.query(
      `SELECT r.recruit_id, r.title, r.content, r.tags, r.status, r.created_at, u.nickname, u.avatar
       FROM recruit_post r JOIN \`user\` u ON u.user_id = r.user_id
       WHERE r.is_deleted = 0 AND r.status = 1 AND r.tags LIKE ?
       ORDER BY r.created_at DESC LIMIT ? OFFSET ?`,
      [`%${tag}%`, size, offset]
    );
    rows = rows.map((row) => ({
      recruitId: Number(row.recruit_id), title: row.title, summary: String(row.content || '').slice(0, 120),
      tags: String(row.tags || '').split(',').filter(Boolean), status: Number(row.status), createdAt: toIso(row.created_at),
      author: { nickname: row.nickname, avatar: signMediaUrl(row.avatar) },
    }));
  }
  await metrics.record(`tag_aggregate_${type}`);
  return ok(res, { tag, eligible: true, type, total, page, size, list: rows });
}
module.exports = { aggregate, demoCount };
