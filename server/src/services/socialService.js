/**
 * v0.20 社交通用能力：拉黑校验、发布状态、评论目标解析、通知、公开用户视图。
 */
const db = require('../config/db');
const { SOCIAL, USER, DAY_MS } = require('../utils/constants');
const { forbidden, notFound, unauthorized } = require('../utils/http');

async function isBlocked(a, b) {
  const rows = await db.query(
    'SELECT 1 FROM user_blacklist WHERE (user_id = ? AND blocked_user_id = ?) OR (user_id = ? AND blocked_user_id = ?) LIMIT 1',
    [a, b, b, a]
  );
  return rows.length > 0;
}

async function assertNotBlocked(a, b) {
  if (await isBlocked(a, b)) throw forbidden('你暂时无法进行这个操作');
}

async function canPublish(userId) {
  const rows = await db.query('SELECT status, mute_until, delete_status FROM `user` WHERE user_id = ? LIMIT 1', [userId]);
  const user = rows[0];
  if (!user) throw unauthorized('这个账号不存在了');
  if (Number(user.delete_status) !== USER.DELETE_STATUS.NORMAL) throw forbidden('账号处于注销冷静期，暂时无法发布内容');
  if (Number(user.status) === USER.STATUS.BANNED) throw forbidden('账号已被封禁，无法发布内容');
  if (Number(user.status) === USER.STATUS.MUTED) {
    const until = user.mute_until ? new Date(user.mute_until).getTime() : 0;
    if (!until || until > Date.now()) throw forbidden('账号已被禁言，无法发布内容');
  }
}

async function isMember(communityId, userId) {
  const rows = await db.query(
    'SELECT role, status FROM community_member WHERE community_id = ? AND user_id = ? LIMIT 1',
    [communityId, userId]
  );
  return rows[0] || null;
}

/**
 * 解析评论/举报目标：返回 ownerId、commentEnabled、title、link。
 * 私密作品仅作者可见；社群内容仅成员可见。
 */
async function getTarget(targetType, targetId, viewerId) {
  const type = Number(targetType);
  const id = Number(targetId);

  if (type === SOCIAL.COMMENT.TARGET.DEMO) {
    const rows = await db.query(
      'SELECT demo_id, user_id, title, is_deleted, is_public, is_blocked, comment_status FROM music_demo WHERE demo_id = ? LIMIT 1',
      [id]
    );
    const demo = rows[0];
    if (!demo || Number(demo.is_deleted) === 1 || Number(demo.is_blocked) === 1) throw notFound('这个作品不可用');
    if (Number(demo.is_public) !== 1 && Number(demo.user_id) !== Number(viewerId)) throw notFound('这个作品不可用');
    return {
      type,
      id,
      ownerId: Number(demo.user_id),
      title: demo.title,
      commentEnabled: Number(demo.comment_status) === 1,
      link: `/demo/${demo.demo_id}`,
    };
  }

  if (type === SOCIAL.COMMENT.TARGET.POST) {
    const rows = await db.query(
      `SELECT p.post_id, p.community_id, p.user_id, p.content, p.is_deleted, p.comment_enabled,
         c.owner_id, c.dissolve_status
       FROM community_post p JOIN community c ON c.community_id = p.community_id
       WHERE p.post_id = ? LIMIT 1`,
      [id]
    );
    const post = rows[0];
    if (!post || Number(post.is_deleted) === 1) throw notFound('这个帖子不可用');
    if (Number(post.dissolve_status) > 0) throw forbidden('社群处于只读期，暂时不能互动');
    const member = await isMember(post.community_id, viewerId);
    if (!member && Number(post.owner_id) !== Number(viewerId)) throw forbidden('加入社群后才能查看这个帖子');
    if (member && Number(member.status) !== SOCIAL.COMMUNITY.MEMBER_STATUS.NORMAL && Number(post.owner_id) !== Number(viewerId)) {
      throw forbidden('你已被移出这个社群');
    }
    return {
      type,
      id,
      ownerId: Number(post.user_id),
      title: String(post.content || '').slice(0, 30),
      commentEnabled: Number(post.comment_enabled) === 1,
      link: `/community/post/${post.post_id}`,
    };
  }

  if (type === SOCIAL.COMMENT.TARGET.RECRUIT) {
    const rows = await db.query(
      'SELECT recruit_id, user_id, title, is_deleted, status, comment_enabled FROM recruit_post WHERE recruit_id = ? LIMIT 1',
      [id]
    );
    const recruit = rows[0];
    if (!recruit || Number(recruit.is_deleted) === 1) throw notFound('这个招募不可用');
    return {
      type,
      id,
      ownerId: Number(recruit.user_id),
      title: recruit.title,
      commentEnabled: Number(recruit.comment_enabled) === 1,
      link: `/recruit/${recruit.recruit_id}`,
    };
  }

  throw notFound('目标类型不正确');
}

async function setCommentEnabled(targetType, targetId, enabled) {
  const type = Number(targetType);
  if (type === SOCIAL.COMMENT.TARGET.DEMO) {
    await db.execute('UPDATE music_demo SET comment_status = ? WHERE demo_id = ?', [enabled ? 1 : 0, targetId]);
  } else if (type === SOCIAL.COMMENT.TARGET.POST) {
    await db.execute('UPDATE community_post SET comment_enabled = ? WHERE post_id = ?', [enabled ? 1 : 0, targetId]);
  } else if (type === SOCIAL.COMMENT.TARGET.RECRUIT) {
    await db.execute('UPDATE recruit_post SET comment_enabled = ? WHERE recruit_id = ?', [enabled ? 1 : 0, targetId]);
  }
}

async function notify(userId, { type, title, content = '', link = '' }) {
  if (!userId) return;
  await db.execute(
    'INSERT INTO notification (user_id, type, title, content, link) VALUES (?, ?, ?, ?, ?)',
    [Number(userId), type, String(title).slice(0, 100), String(content).slice(0, 500), String(link).slice(0, 255)]
  );
}

async function notifyFollowers(authorId, demoId, title) {
  await db.execute(
    `INSERT INTO notification (user_id, type, title, content, link)
     SELECT follower_id, 'follow', '关注的创作者发布了新作品', ?, ? FROM user_follow WHERE following_id = ? AND follower_id <> ?`,
    [String(title).slice(0, 500), `/demo/${demoId}`, authorId, authorId]
  );
}

function toPublicUser(row) {
  if (!row) return null;
  const deleted = Number(row.delete_status) === USER.DELETE_STATUS.DELETED;
  const created = row.created_at ? new Date(row.created_at) : new Date();
  const createDays = Math.max(1, Math.floor((Date.now() - created.getTime()) / DAY_MS) + 1);
  return {
    userId: Number(row.user_id),
    username: row.username,
    nickname: deleted ? '已注销用户' : row.nickname,
    avatar: row.avatar,
    bio: deleted ? '' : row.bio || '',
    createDays,
    followPublic: Number(row.follow_public) === 1,
    deleted,
  };
}

async function publicUser(userId) {
  const rows = await db.query(
    'SELECT user_id, username, nickname, avatar, bio, delete_status, follow_public, created_at FROM `user` WHERE user_id = ? LIMIT 1',
    [userId]
  );
  return toPublicUser(rows[0]);
}

async function assertTargetOwner(target, userId) {
  if (Number(target.ownerId) !== Number(userId)) throw forbidden('只有内容作者可以操作');
}

module.exports = {
  isBlocked,
  assertNotBlocked,
  canPublish,
  isMember,
  getTarget,
  setCommentEnabled,
  notify,
  notifyFollowers,
  publicUser,
  toPublicUser,
  assertTargetOwner,
};
