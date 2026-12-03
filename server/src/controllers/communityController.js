/**
 * 兴趣社群：创建、加入、帖子、成员与社群黑名单。
 */
const bcrypt = require('bcryptjs');
const communityModel = require('../models/communityModel');
const social = require('../services/socialService');
const { SOCIAL } = require('../utils/constants');
const { ok, badRequest, forbidden, notFound, conflict } = require('../utils/http');
const { parseId, parsePage, assert, requireString, optionalString } = require('../utils/validate');
const { signMediaUrl } = require('../utils/mediaSign');
const db = require('../config/db');

function mapCommunity(row, extra = {}) {
  return {
    communityId: row.community_id,
    ownerId: row.owner_id,
    name: row.name,
    communityNo: row.community_no,
    description: row.description,
    coverUrl: signMediaUrl(row.cover_url),
    announcement: row.announcement,
    joinMode: row.join_mode,
    isPublic: Number(row.is_public) === 1,
    memberCount: row.member_count,
    postCount: row.post_count,
    lastPostAt: row.last_post_at,
    dissolveStatus: Number(row.dissolve_status) || 0,
    dissolveAt: row.dissolve_at,
    readOnly: Number(row.dissolve_status) > 0,
    inactive: Number(row.inactive) === 1,
    createdAt: row.created_at,
    ...extra,
  };
}

function mapPost(row) {
  let images = [];
  try {
    images = row.images ? JSON.parse(row.images) : [];
  } catch {
    images = [];
  }
  const deleted = Number(row.delete_status) === 2;
  return {
    postId: row.post_id,
    communityId: row.community_id,
    content: row.content,
    images: images.map((url) => signMediaUrl(url)),
    imagePaths: images,
    isPinned: Number(row.is_pinned) === 1,
    isFeatured: Number(row.is_featured) === 1,
    featuredAt: row.featured_at,
    likeCount: row.like_count,
    commentCount: row.comment_count,
    commentEnabled: Number(row.comment_enabled) === 1,
    liked: Boolean(row.liked),
    demo: row.demo_id && !Number(row.demo_is_deleted)
      ? {
          demoId: row.demo_id,
          title: row.demo_title || '作品已下架',
          coverUrl: signMediaUrl(row.demo_cover),
          ownerId: row.demo_owner_id,
          available: Number(row.demo_is_public) === 1 && Number(row.demo_is_blocked) === 0,
        }
      : null,
    createdAt: row.created_at,
    author: {
      userId: row.user_id,
      nickname: deleted ? '已注销用户' : row.nickname,
      avatar: signMediaUrl(row.avatar),
      banned: Number(row.author_status) === 2,
    },
  };
}

async function assertCommunity(communityId) {
  const community = await communityModel.findById(communityId);
  if (!community || Number(community.status) !== 0) throw notFound('社群不存在');
  return community;
}

async function membershipOrThrow(communityId, userId) {
  const member = await communityModel.membership(communityId, userId);
  if (!member) throw forbidden('加入社群后才能查看');
  if (Number(member.status) !== SOCIAL.COMMUNITY.MEMBER_STATUS.NORMAL) throw forbidden('你已被移出这个社群');
  return member;
}

async function assertManager(community, member) {
  if (Number(community.owner_id) === Number(member.user_id) || Number(member.role) <= SOCIAL.COMMUNITY.ROLE.ADMIN) return;
  throw forbidden('仅群主或管理员可操作');
}

async function uniqueNo(custom) {
  if (custom) {
    const value = String(custom).trim();
    assert(/^[A-Za-z0-9]{4,12}$/.test(value), '社群号需为 4-12 位字母或数字');
    if (await communityModel.findByNo(value)) throw conflict('这个社群号已被使用');
    return value;
  }
  for (let i = 0; i < 8; i += 1) {
    const value = `C${Math.floor(100000 + Math.random() * 900000)}`;
    if (!(await communityModel.findByNo(value))) return value;
  }
  throw badRequest('社群号生成失败，请手动填写');
}

function parseImages(input) {
  if (input === undefined || input === null) return null;
  assert(Array.isArray(input), '配图格式不正确');
  const images = input.slice(0, SOCIAL.COMMUNITY.POST_MAX_IMAGES);
  for (const url of images) {
    assert(typeof url === 'string' && url.startsWith('/uploads/') && url.length <= 255, '配图地址不正确');
  }
  return images;
}

async function list(req, res) {
  const { page, pageSize, offset } = parsePage(req.query, SOCIAL.COMMUNITY.PAGE_SIZE, 50);
  const keyword = String(req.query.keyword || '').trim();
  const [rows, total] = await Promise.all([
    communityModel.listPublic({ keyword, pageSize, offset }),
    communityModel.countPublic({ keyword }),
  ]);
  return ok(res, { list: rows.map((row) => mapCommunity(row)), total, page, pageSize });
}

async function my(req, res) {
  const rows = await communityModel.myCommunities(req.user.user_id);
  return ok(res, { list: rows.map((row) => mapCommunity(row, { role: row.role })) });
}

async function create(req, res) {
  await social.canPublish(req.user.user_id);
  const owned = await communityModel.countOwned(req.user.user_id);
  if (owned >= SOCIAL.COMMUNITY.MAX_PER_USER) throw badRequest('最多创建 2 个社群，解散后可再创建');

  const name = requireString(req.body.name, '社群名称', { min: 2, max: SOCIAL.COMMUNITY.NAME_MAX });
  const description = optionalString(req.body.description, '社群简介', { max: SOCIAL.COMMUNITY.DESC_MAX });
  const announcement = optionalString(req.body.announcement, '社群公告', { max: SOCIAL.COMMUNITY.ANNOUNCEMENT_MAX });
  if (announcement) await require('../services/sensitiveService').assertSafe(announcement, { scene: 'community_announcement', userId: req.user.user_id, ip: req.ip });
  const joinMode = Number(req.body.joinMode) || SOCIAL.COMMUNITY.JOIN.OPEN;
  assert([1, 2, 3].includes(joinMode), '加入方式不正确');
  const isPublic = req.body.isPublic === undefined ? 1 : req.body.isPublic === true || Number(req.body.isPublic) === 1 ? 1 : 0;
  const communityNo = await uniqueNo(req.body.communityNo);

  let passwordHash = null;
  if (joinMode === SOCIAL.COMMUNITY.JOIN.PASSWORD) {
    const password = requireString(req.body.joinPassword, '入群密码', { min: 4, max: 32 });
    passwordHash = await bcrypt.hash(password, 10);
  }

  const communityId = await communityModel.create({
    ownerId: req.user.user_id,
    name,
    communityNo,
    description,
    coverUrl: req.body.coverUrl && String(req.body.coverUrl).startsWith('/uploads/') ? String(req.body.coverUrl) : null,
    announcement,
    joinMode,
    joinPasswordHash: passwordHash,
    isPublic,
  });
  await communityModel.addMember(communityId, req.user.user_id, SOCIAL.COMMUNITY.ROLE.OWNER);
  const community = await assertCommunity(communityId);
  return ok(res, mapCommunity(community, { isMember: true, role: 1 }), '社群已创建');
}

async function detail(req, res) {
  const community = await assertCommunity(parseId(req.params.id, '社群ID'));
  const member = await communityModel.membership(community.community_id, req.user.user_id);
  const apply = await communityModel.pendingApply(community.community_id, req.user.user_id);
  return ok(
    res,
    mapCommunity(community, {
      isMember: Boolean(member && Number(member.status) === 1),
      role: member ? member.role : 0,
      applyPending: Boolean(apply),
      blacklisted: await communityModel.isBlacklisted(community.community_id, req.user.user_id),
    })
  );
}

async function update(req, res) {
  const community = await assertCommunity(parseId(req.params.id, '社群ID'));
  if (Number(community.owner_id) !== Number(req.user.user_id)) throw forbidden('只有群主可以修改社群设置');

  const data = {};
  if (req.body.name !== undefined) data.name = requireString(req.body.name, '社群名称', { min: 2, max: SOCIAL.COMMUNITY.NAME_MAX });
  if (req.body.description !== undefined) data.description = optionalString(req.body.description, '社群简介', { max: SOCIAL.COMMUNITY.DESC_MAX });
  if (req.body.announcement !== undefined) {
    data.announcement = optionalString(req.body.announcement, '社群公告', { max: SOCIAL.COMMUNITY.ANNOUNCEMENT_MAX });
    if (data.announcement) await require('../services/sensitiveService').assertSafe(data.announcement, { scene: 'community_announcement', userId: req.user.user_id, ip: req.ip });
  }
  if (req.body.coverUrl !== undefined) {
    assert(!req.body.coverUrl || String(req.body.coverUrl).startsWith('/uploads/'), '封面地址不正确');
    data.cover_url = req.body.coverUrl || null;
  }
  if (req.body.isPublic !== undefined) data.is_public = req.body.isPublic === true || Number(req.body.isPublic) === 1 ? 1 : 0;
  if (req.body.joinMode !== undefined) {
    const mode = Number(req.body.joinMode);
    assert([1, 2, 3].includes(mode), '加入方式不正确');
    data.join_mode = mode;
    if (mode === SOCIAL.COMMUNITY.JOIN.PASSWORD) {
      if (req.body.joinPassword) {
        const password = requireString(req.body.joinPassword, '入群密码', { min: 4, max: 32 });
        data.join_password_hash = await bcrypt.hash(password, 10);
      } else if (!community.join_password_hash) {
        throw badRequest('请设置入群密码');
      }
    } else {
      data.join_password_hash = null;
    }
  }
  await communityModel.update(community.community_id, data);
  if (data.announcement !== undefined && data.announcement && data.announcement !== community.announcement) {
    await db.execute(
      `INSERT INTO notification (user_id, type, title, content, link)
       SELECT user_id, 'system', '社群公告已更新', '群主更新了公告，去看看吧', ? FROM community_member
       WHERE community_id = ? AND status = 1 AND user_id <> ?`,
      [`/community/${community.community_id}`, community.community_id, req.user.user_id]
    );
  }
  return ok(res, mapCommunity(await assertCommunity(community.community_id)), '社群设置已更新');
}

async function join(req, res) {
  const community = await assertCommunity(parseId(req.params.id, '社群ID'));
  if (Number(community.dissolve_status) > 0) throw forbidden('社群处于只读期，暂时不能加入');
  if (await communityModel.isBlacklisted(community.community_id, req.user.user_id)) throw forbidden('你暂时无法加入这个社群');
  const member = await communityModel.membership(community.community_id, req.user.user_id);
  if (member && Number(member.status) === 1) throw badRequest('你已经在社群里了');
  if (member && Number(member.status) === 2) throw forbidden('你暂时无法加入这个社群');

  const mode = Number(community.join_mode);
  if (mode === SOCIAL.COMMUNITY.JOIN.PASSWORD) {
    const password = requireString(req.body.password, '入群密码', { min: 1, max: 32 });
    if (!community.join_password_hash || !(await bcrypt.compare(password, community.join_password_hash))) {
      throw badRequest('入群密码不正确');
    }
  }
  if (mode === SOCIAL.COMMUNITY.JOIN.APPLY) throw badRequest('这个社群需要申请加入');

  await communityModel.addMember(community.community_id, req.user.user_id);
  return ok(res, { joined: true }, '已加入社群');
}

async function apply(req, res) {
  const community = await assertCommunity(parseId(req.params.id, '社群ID'));
  if (Number(community.dissolve_status) > 0) throw forbidden('社群处于只读期，暂时不能申请');
  if (Number(community.join_mode) !== SOCIAL.COMMUNITY.JOIN.APPLY) throw badRequest('这个社群不需要申请');
  if (await communityModel.isBlacklisted(community.community_id, req.user.user_id)) throw forbidden('你暂时无法加入这个社群');
  const member = await communityModel.membership(community.community_id, req.user.user_id);
  if (member && Number(member.status) === 1) throw badRequest('你已经在社群里了');
  if (await communityModel.pendingApply(community.community_id, req.user.user_id)) throw badRequest('申请已提交，等群主审核');

  const rejected = await communityModel.lastRejected(community.community_id, req.user.user_id);
  if (rejected && Date.now() - new Date(rejected.created_at).getTime() < 24 * 60 * 60 * 1000) {
    throw badRequest('申请被拒后 24 小时才能再次申请');
  }

  const reason = optionalString(req.body.reason, '申请理由', { max: 200 });
  await communityModel.createApply(community.community_id, req.user.user_id, reason);
  await social.notify(community.owner_id, {
    type: 'system',
    title: '有新的入群申请',
    content: reason || '有人申请加入你的社群',
    link: `/community/${community.community_id}`,
  });
  return ok(res, { pending: true }, '申请已提交，等群主审核');
}

async function applies(req, res) {
  const community = await assertCommunity(parseId(req.params.id, '社群ID'));
  const member = await membershipOrThrow(community.community_id, req.user.user_id);
  await assertManager(community, member);
  const { pageSize, offset } = parsePage(req.query, 20, 50);
  const rows = await communityModel.listApplies(community.community_id, SOCIAL.COMMUNITY.APPLY.PENDING, { pageSize, offset });
  return ok(res, { list: rows });
}

async function handleApply(req, res) {
  const community = await assertCommunity(parseId(req.params.id, '社群ID'));
  const member = await membershipOrThrow(community.community_id, req.user.user_id);
  await assertManager(community, member);
  const applyId = parseId(req.params.applyId, '申请ID');
  const status = Number(req.body.status);
  assert([1, 2].includes(status), '审核结果不正确');

  const rows = await db.query('SELECT * FROM community_apply WHERE apply_id = ? AND community_id = ? LIMIT 1', [
    applyId,
    community.community_id,
  ]);
  const applyRow = rows[0];
  if (!applyRow || Number(applyRow.status) !== SOCIAL.COMMUNITY.APPLY.PENDING) throw notFound('申请不存在或已处理');

  await communityModel.handleApply(applyId, status, req.user.user_id);
  if (status === SOCIAL.COMMUNITY.APPLY.APPROVED) {
    await communityModel.addMember(community.community_id, applyRow.user_id);
    await social.notify(applyRow.user_id, {
      type: 'system',
      title: '入群申请已通过',
      content: `你已加入「${community.name}」`,
      link: `/community/${community.community_id}`,
    });
  } else {
    await social.notify(applyRow.user_id, {
      type: 'system',
      title: '入群申请未通过',
      content: `「${community.name}」暂时没有通过你的申请`,
      link: `/community/${community.community_id}`,
    });
  }
  return ok(res, null, status === 1 ? '已通过申请' : '已拒绝申请');
}

async function checkinStatus(req, res) {
  const communityId = parseId(req.params.id, '社群ID');
  await assertCommunity(communityId);
  await membershipOrThrow(communityId, req.user.user_id);
  return ok(res, await communityModel.checkinStatus(communityId, req.user.user_id));
}

async function checkin(req, res) {
  const communityId = parseId(req.params.id, '社群ID');
  const community = await assertCommunity(communityId);
  if (Number(community.dissolve_status) > 0) throw forbidden('社群处于只读期，暂时不能签到');
  await membershipOrThrow(communityId, req.user.user_id);
  return ok(res, await communityModel.checkIn(communityId, req.user.user_id), '签到成功');
}

async function posts(req, res) {
  const community = await assertCommunity(parseId(req.params.id, '社群ID'));
  await membershipOrThrow(community.community_id, req.user.user_id);
  const { page, pageSize, offset } = parsePage(req.query, 10, 50);
  const keyword = String(req.query.keyword || '').trim();
  const featured = req.query.featured === '1' || req.query.featured === 'true';
  const [rows, total] = await Promise.all([
    communityModel.listPosts(community.community_id, req.user.user_id, { pageSize, offset, keyword, featured }),
    communityModel.countPosts(community.community_id, { keyword, featured }),
  ]);
  return ok(res, { list: rows.map(mapPost), total, page, pageSize });
}

async function createPost(req, res) {
  const community = await assertCommunity(parseId(req.params.id, '社群ID'));
  if (Number(community.dissolve_status) > 0) throw forbidden('社群处于只读期，暂时不能发帖');
  await membershipOrThrow(community.community_id, req.user.user_id);
  await social.canPublish(req.user.user_id);
  const content = requireString(req.body.content, '帖子内容', { min: 1, max: 5000 });
  await require('../services/sensitiveService').assertSafe(content, { scene: 'post', userId: req.user.user_id, ip: req.ip });
  const images = parseImages(req.body.images);
  const demoId = req.body.demoId ? parseId(req.body.demoId, '作品ID') : null;
  if (demoId) {
    const demos = await db.query(
      'SELECT 1 FROM music_demo WHERE demo_id = ? AND user_id = ? AND is_deleted = 0 AND is_public = 1 AND is_blocked = 0 LIMIT 1',
      [demoId, req.user.user_id]
    );
    assert(demos.length, '只能插入自己公开的作品');
  }
  const commentEnabled = req.body.commentEnabled === false || Number(req.body.commentEnabled) === 0 ? 0 : 1;
  const postId = await communityModel.createPost({
    communityId: community.community_id,
    userId: req.user.user_id,
    content,
    images,
    demoId,
    commentEnabled,
  });
  const mentions = Array.isArray(req.body.mentions) ? [...new Set(req.body.mentions.map(Number))] : [];
  for (const userId of mentions.slice(0, 5)) {
    if (!userId || userId === req.user.user_id) continue;
    if (await social.isBlocked(userId, req.user.user_id)) continue;
    await social.notify(userId, {
      type: 'comment',
      title: '有人在社群里提到了你',
      content: content.slice(0, 80),
      link: `/community/post/${postId}`,
    });
  }
  return ok(res, { postId }, '帖子已发布');
}

async function postDetail(req, res) {
  const post = await communityModel.findPost(parseId(req.params.postId, '帖子ID'));
  if (!post || Number(post.is_deleted) === 1) throw notFound('帖子不存在');
  await membershipOrThrow(post.community_id, req.user.user_id);
  const liked = await db.query('SELECT 1 FROM community_post_like WHERE post_id = ? AND user_id = ? LIMIT 1', [
    post.post_id,
    req.user.user_id,
  ]);
  return ok(res, {
    ...mapPost({ ...post, liked: liked.length ? 1 : 0 }),
    community: {
      communityId: post.community_id,
      name: post.community_name,
      communityNo: post.community_no,
      isOwner: Number(post.community_owner_id) === Number(req.user.user_id),
    },
  });
}

async function canModifyPost(post, userId) {
  if (Number(post.user_id) === Number(userId)) {
    return Date.now() - new Date(post.created_at).getTime() <= SOCIAL.COMMUNITY.POST_EDIT_MINUTES * 60 * 1000;
  }
  const member = await communityModel.membership(post.community_id, userId);
  return Boolean(member && Number(member.role) <= SOCIAL.COMMUNITY.ROLE.ADMIN && Number(member.status) === 1);
}

async function editPost(req, res) {
  const post = await communityModel.findPost(parseId(req.params.postId, '帖子ID'));
  if (!post || Number(post.is_deleted) === 1) throw notFound('帖子不存在');
  if (!(await canModifyPost(post, req.user.user_id))) throw forbidden('发布 3 分钟后仅群主或管理员可处理');
  const content = requireString(req.body.content, '帖子内容', { min: 1, max: 5000 });
  await require('../services/sensitiveService').assertSafe(content, { scene: 'post', userId: req.user.user_id, ip: req.ip });
  const images = parseImages(req.body.images);
  await communityModel.updatePost(post.post_id, { content, images });
  return ok(res, null, '帖子已更新');
}

async function deletePost(req, res) {
  const post = await communityModel.findPost(parseId(req.params.postId, '帖子ID'));
  if (!post || Number(post.is_deleted) === 1) throw notFound('帖子不存在');
  if (!(await canModifyPost(post, req.user.user_id))) throw forbidden('发布 3 分钟后仅群主或管理员可处理');
  await communityModel.softDeletePost(post.post_id);
  return ok(res, null, '帖子已删除');
}

async function pinPost(req, res) {
  const post = await communityModel.findPost(parseId(req.params.postId, '帖子ID'));
  if (!post || Number(post.is_deleted) === 1) throw notFound('帖子不存在');
  const member = await membershipOrThrow(post.community_id, req.user.user_id);
  await assertManager({ owner_id: post.community_owner_id }, member);
  const pinned = req.body.pinned === true || Number(req.body.pinned) === 1;
  if (pinned && (await communityModel.countPinned(post.community_id)) >= 3) {
    throw badRequest('最多同时置顶 3 条，请先取消原有置顶');
  }
  await communityModel.setPinned(post.post_id, pinned);
  return ok(res, null, pinned ? '已置顶' : '已取消置顶');
}

async function featurePost(req, res) {
  const post = await communityModel.findPost(parseId(req.params.postId, '帖子ID'));
  if (!post || Number(post.is_deleted) === 1) throw notFound('帖子不存在');
  const member = await membershipOrThrow(post.community_id, req.user.user_id);
  await assertManager({ owner_id: post.community_owner_id }, member);
  const featured = req.body.featured === true || Number(req.body.featured) === 1;
  await communityModel.setFeatured(post.post_id, featured);
  return ok(res, null, featured ? '已加精' : '已取消加精');
}

async function likePost(req, res) {
  const post = await communityModel.findPost(parseId(req.params.postId, '帖子ID'));
  if (!post || Number(post.is_deleted) === 1) throw notFound('帖子不存在');
  const community = await assertCommunity(post.community_id);
  if (Number(community.dissolve_status) > 0) throw forbidden('社群处于只读期，暂时不能互动');
  await membershipOrThrow(post.community_id, req.user.user_id);
  await communityModel.likePost(post.post_id, req.user.user_id);
  if (Number(post.user_id) !== Number(req.user.user_id)) {
    await social.notify(post.user_id, { type: 'like', title: '你的帖子被点赞了', link: `/community/post/${post.post_id}` });
  }
  return ok(res, null, '已点赞');
}

async function unlikePost(req, res) {
  const post = await communityModel.findPost(parseId(req.params.postId, '帖子ID'));
  if (!post || Number(post.is_deleted) === 1) throw notFound('帖子不存在');
  await membershipOrThrow(post.community_id, req.user.user_id);
  await communityModel.unlikePost(post.post_id, req.user.user_id);
  return ok(res, null, '已取消点赞');
}

async function members(req, res) {
  const community = await assertCommunity(parseId(req.params.id, '社群ID'));
  await membershipOrThrow(community.community_id, req.user.user_id);
  const { pageSize, offset } = parsePage(req.query, 50, 100);
  const rows = await communityModel.listMembers(community.community_id, { pageSize, offset });
  return ok(res, {
    list: rows.map((row) => ({ ...social.toPublicUser(row), role: row.role, joinedAt: row.joined_at })),
  });
}

async function removeMember(req, res) {
  const community = await assertCommunity(parseId(req.params.id, '社群ID'));
  const me = await membershipOrThrow(community.community_id, req.user.user_id);
  await assertManager(community, me);
  const targetId = parseId(req.params.userId, '用户ID');
  if (targetId === Number(community.owner_id)) throw forbidden('不能移出群主');
  await communityModel.addBlacklist(community.community_id, targetId);
  await communityModel.removeMember(community.community_id, targetId);
  return ok(res, null, '已移出社群');
}

async function blacklist(req, res) {
  const community = await assertCommunity(parseId(req.params.id, '社群ID'));
  const me = await membershipOrThrow(community.community_id, req.user.user_id);
  await assertManager(community, me);
  const rows = await communityModel.listBlacklist(community.community_id);
  return ok(res, { list: rows.map(social.toPublicUser) });
}

async function addBlacklist(req, res) {
  const community = await assertCommunity(parseId(req.params.id, '社群ID'));
  const me = await membershipOrThrow(community.community_id, req.user.user_id);
  await assertManager(community, me);
  const targetId = parseId(req.params.userId, '用户ID');
  if (targetId === Number(community.owner_id)) throw forbidden('不能拉黑群主');
  await communityModel.addBlacklist(community.community_id, targetId);
  await communityModel.removeMember(community.community_id, targetId);
  return ok(res, null, '已加入社群黑名单');
}

async function removeBlacklist(req, res) {
  const community = await assertCommunity(parseId(req.params.id, '社群ID'));
  const me = await membershipOrThrow(community.community_id, req.user.user_id);
  await assertManager(community, me);
  await communityModel.removeBlacklist(community.community_id, parseId(req.params.userId, '用户ID'));
  return ok(res, null, '已移出社群黑名单');
}

async function exitCommunity(req, res) {
  const community = await assertCommunity(parseId(req.params.id, '社群ID'));
  const me = await communityModel.membership(community.community_id, req.user.user_id);
  if (!me) throw badRequest('你不在这个社群里');
  if (Number(community.owner_id) === Number(req.user.user_id)) {
    const admin = await communityModel.oldestAdmin(community.community_id);
    if (!admin) throw badRequest('暂无管理员可移交，请先设置管理员或提交人工处理');
    await communityModel.transferOwner(community.community_id, admin.user_id);
    await db.execute('UPDATE community_member SET role = 3 WHERE community_id = ? AND user_id = ?', [
      community.community_id,
      req.user.user_id,
    ]);
    await social.notify(admin.user_id, { type: 'system', title: '你已成为群主', content: `「${community.name}」已移交给你`, link: `/community/${community.community_id}` });
  }
  await communityModel.removeMember(community.community_id, req.user.user_id);
  return ok(res, null, '已退出社群');
}

async function dissolve(req, res) {
  const community = await assertCommunity(parseId(req.params.id, '社群ID'));
  if (Number(community.owner_id) !== Number(req.user.user_id)) throw forbidden('只有群主可以解散社群');
  if (Number(community.dissolve_status) > 0) throw badRequest('社群已在解散流程中');
  await communityModel.requestDissolve(community.community_id);
  return ok(res, { dissolveDays: 7 }, '解散申请已提交，社群进入 7 天只读期');
}

async function cancelDissolve(req, res) {
  const community = await assertCommunity(parseId(req.params.id, '社群ID'));
  if (Number(community.owner_id) !== Number(req.user.user_id)) throw forbidden('只有群主可以撤销解散');
  if (Number(community.dissolve_status) !== 1) throw badRequest('当前没有可撤销的解散申请');
  await communityModel.cancelDissolve(community.community_id);
  return ok(res, null, '已撤销解散，社群恢复正常');
}

async function transfer(req, res) {
  const community = await assertCommunity(parseId(req.params.id, '社群ID'));
  if (Number(community.owner_id) !== Number(req.user.user_id)) throw forbidden('只有群主可以移交');
  const targetId = parseId(req.body.userId, '用户ID');
  const target = await communityModel.membership(community.community_id, targetId);
  if (!target || Number(target.status) !== 1) throw badRequest('对方不是社群成员');
  await communityModel.transferOwner(community.community_id, targetId);
  await db.execute('UPDATE community_member SET role = 3 WHERE community_id = ? AND user_id = ?', [
    community.community_id,
    req.user.user_id,
  ]);
  await social.notify(targetId, { type: 'system', title: '你已成为群主', content: `「${community.name}」已移交给你`, link: `/community/${community.community_id}` });
  return ok(res, null, '群主已移交');
}

module.exports = {
  list,
  my,
  create,
  detail,
  update,
  join,
  apply,
  applies,
  handleApply,
  posts,
  checkinStatus,
  checkin,
  createPost,
  postDetail,
  editPost,
  deletePost,
  pinPost,
  featurePost,
  likePost,
  unlikePost,
  members,
  removeMember,
  blacklist,
  addBlacklist,
  removeBlacklist,
  exitCommunity,
  dissolve,
  cancelDissolve,
  transfer,
};
