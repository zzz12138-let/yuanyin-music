/**
 * 作品：发布、列表（分类/搜索/标签）、详情、编辑（3次上限）、播放上报、
 * 回收站、私密分享密钥。
 */
const crypto = require('crypto');
const db = require('../config/db');
const demoModel = require('../models/demoModel');
const tagModel = require('../models/tagModel');
const shareModel = require('../models/shareModel');
const challengeModel = require('../models/challengeModel');
const settingService = require('../services/settingService');
const playGuard = require('../utils/playGuard');
const { ok, badRequest, forbidden, notFound } = require('../utils/http');
const {
  requireString,
  optionalString,
  parseId,
  parsePage,
  parseCategory,
  parseBoolInt,
  normalizeTags,
  assert,
} = require('../utils/validate');
const { DEMO, SHARE, DAY_MS } = require('../utils/constants');
const { processAudio, processImage, safeUnlink } = require('../utils/uploadService');
const { removeUploadByUrl } = require('../utils/fileCleanup');
const { mapDemo, DEFAULT_COVER } = require('../utils/mappers');
const { signMediaUrl } = require('../utils/mediaSign');
const socialService = require('../services/socialService');
const { toIso } = require('../utils/datetime');
const { sanitizeText } = require('../utils/sanitize');
const { recycleDaysLeft } = require('../utils/time');

const pick = (body, camel, snake) => (body[camel] !== undefined ? body[camel] : body[snake]);
const pageResult = (total, list, page, pageSize) => ({ total, list, page, pageSize });

async function attachTags(demo) {
  if (!demo) return demo;
  const map = await tagModel.getTagsByDemoIds([demo.demoId]);
  demo.tags = map.get(demo.demoId) || [];
  return demo;
}

/* ------------------------------ 发布 ------------------------------ */
async function publish(req, res) {
  if (!(await settingService.isEnabled('publish_enabled'))) {
    throw forbidden('发布功能暂时关闭，先听听别人的作品吧');
  }
  const userId = req.user.user_id;
  const title = requireString(sanitizeText(req.body.title), '作品标题', { max: DEMO.TITLE_MAX });
  const description = optionalString(sanitizeText(req.body.description), '作品简介', { max: DEMO.DESCRIPTION_MAX });
  await require('../services/sensitiveService').assertSafe(`${title} ${description || ''}`, { scene: 'demo', userId: req.user.user_id, ip: req.ip });
  const lyrics = optionalString(sanitizeText(req.body.lyrics), '歌词', { max: DEMO.LYRICS_MAX });
  const category = Number(req.body.category);
  assert([1, 2, 3].includes(category), '请选择作品分类');
  const tags = normalizeTags(req.body.tags);
  const isPublic = parseBoolInt(pick(req.body, 'isPublic', 'is_public'), 1);
  const allowDownload = parseBoolInt(pick(req.body, 'allowDownload', 'allow_download'), 0);
  const challengeId = req.body.challengeId ? Number(req.body.challengeId) : null;
  if (challengeId) {
    const challenge = await challengeModel.find(challengeId);
    if (!challenge || Number(challenge.status) !== 1) throw badRequest('这个活动当前不在投稿中');
  }

  const audioFile = req.files?.audio?.[0];
  const coverFile = req.files?.cover?.[0];
  if (!audioFile) throw badRequest('请上传音频文件');

  let audio = null;
  let cover = null;
  let demoId = null;
  try {
    audio = await processAudio(audioFile, userId);
    if (coverFile) cover = await processImage(coverFile, 'cover', userId);

    demoId = await demoModel.create({
      userId,
      title,
      description,
      lyrics,
      category,
      coverUrl: cover ? cover.url : DEFAULT_COVER,
      coverThumbUrl: cover ? cover.thumbUrl : null,
      audioUrl: audio.url,
      duration: audio.duration,
      fileSize: audio.size,
      isPublic,
      allowDownload,
    });

    if (tags.length) {
      const tagIds = await tagModel.findOrCreateMany(tags);
      await tagModel.setDemoTags(demoId, tagIds);
    }

    if (challengeId && isPublic) {
      const challenge = await challengeModel.find(challengeId);
      if (challenge) {
        await challengeModel.addEntry(challengeId, demoId, userId);
        await db.execute('INSERT IGNORE INTO demo_tag (demo_id, tag_id) VALUES (?, ?)', [demoId, challenge.tag_id]);
      }
    }

    if (isPublic) {
      await socialService.notifyFollowers(userId, demoId, title);
    }
  } catch (err) {
    if (audio?.url) removeUploadByUrl(audio.url);
    if (cover?.url) removeUploadByUrl(cover.url);
    throw err;
  } finally {
    safeUnlink(audioFile?.path);
    safeUnlink(coverFile?.path);
  }

  const detail = await demoModel.findDetail(demoId, userId);
  return ok(
    res,
    await attachTags(mapDemo(detail)),
    isPublic ? '发布成功，你的 Demo 已经和大家见面啦' : '已保存为私密草稿，随时可以继续完善'
  );
}

/* ------------------------------ 列表 / 详情 ------------------------------ */
async function list(req, res) {
  const category = parseCategory(req.query.category);
  const keyword = String(req.query.keyword || '').trim().slice(0, 50);
  const tag = String(req.query.tag || '').trim().slice(0, 32);
  const featured = req.query.featured === '1' || req.query.featured === 'true';
  const { page, pageSize, offset } = parsePage(req.query, 10, DEMO.PAGE_SIZE_MAX);

  const rows = await demoModel.listPublic({ category, keyword, tag, featured, pageSize, offset });
  const total = await demoModel.countPublic({ category, keyword, tag, featured });
  return ok(res, pageResult(total, rows.map(mapDemo), page, pageSize));
}

async function listMine(req, res) {
  const { page, pageSize, offset } = parsePage(req.query, 10, DEMO.PAGE_SIZE_MAX);
  const rows = await demoModel.listMine(req.user.user_id, { pageSize, offset });
  const total = await demoModel.countMine(req.user.user_id);
  return ok(res, pageResult(total, rows.map(mapDemo), page, pageSize));
}

async function detail(req, res) {
  const demoId = parseId(req.params.id, '作品ID');
  const row = await demoModel.findDetail(demoId, req.user.user_id);
  if (!row) throw notFound('作品不存在或无权访问');

  const demo = await attachTags(mapDemo(row));
  // 详情页语境下「可用」= 未删除且（公开或本人）：作者可以播放自己的私密作品
  demo.isAvailable = row.is_deleted === 0 && (row.is_public === 1 || demo.isOwner === true);
  demo.isCollected = await demoModel.isCollected(req.user.user_id, demoId);
  const sourceRows = await db.query(
    `SELECT r.recruit_id, r.title, r.status FROM recruit_result rr
     JOIN recruit_post r ON r.recruit_id = rr.recruit_id
     WHERE rr.demo_id = ? AND r.is_deleted = 0 ORDER BY rr.result_id ASC LIMIT 1`,
    [demoId]
  );
  demo.sourceRecruit = sourceRows[0]
    ? { recruitId: sourceRows[0].recruit_id, title: sourceRows[0].title, status: sourceRows[0].status }
    : null;

  // 仅作者本人可见分享密钥
  if (demo.isOwner) {
    const expireAt = row.share_expire;
    demo.share = {
      key: row.share_key || null,
      expireAt: toIso(expireAt),
      permanent: Boolean(row.share_key) && !expireAt,
      active: Boolean(row.share_key) && (!expireAt || new Date(expireAt).getTime() > Date.now()),
    };
  }
  return ok(res, demo);
}

/* ------------------------------ 播放上报 ------------------------------ */
async function reportPlay(req, res) {
  const demoId = parseId(req.params.id, '作品ID');
  const row = await demoModel.listByIds([demoId], req.user.user_id).then((rows) => rows[0]);
  if (!row) throw notFound('作品不存在');

  let accessible = row.is_deleted === 0 && (row.is_public === 1 || row.user_id === req.user.user_id);
  // 分享页播放：凭有效分享密钥上报
  if (!accessible && req.body.shareKey) {
    const shared = await shareModel.findByKey(String(req.body.shareKey));
    accessible = Boolean(shared && shared.demo_id === demoId);
  }
  if (!accessible) throw forbidden('该作品暂不可播放');

  // 防刷：IP 频率 + 用户作品去重 + 单作品日上限（见 utils/playGuard.js）
  if (playGuard.shouldCount(req.user.user_id, demoId, req.ip)) {
    await demoModel.incrementPlay(demoId);
  }
  const latest = await demoModel.listByIds([demoId], req.user.user_id);
  return ok(res, { playCount: latest.length ? Number(latest[0].play_count) : 0 }, '播放已记录');
}

/* ---------------------- 公开 / 私密切换（不计修改次数） ---------------------- */
async function toggleStatus(req, res) {
  const demoId = parseId(req.params.id, '作品ID');
  const owned = await demoModel.findOwned(demoId, req.user.user_id);
  if (!owned) throw notFound('作品不存在或无权修改');

  const isPublic = parseBoolInt(pick(req.body, 'isPublic', 'is_public'), owned.is_public);
  await demoModel.update(demoId, { is_public: isPublic });
  return ok(
    res,
    { demoId, isPublic: isPublic === 1 },
    isPublic === 1 ? '作品已设为公开' : '作品已设为私密'
  );
}

/* ------------------------------ 编辑 ------------------------------ */
async function update(req, res) {
  if (!(await settingService.isEnabled('publish_enabled'))) {
    throw forbidden('发布 / 上传功能暂时关闭，晚点再来修改吧');
  }
  const demoId = parseId(req.params.id, '作品ID');
  const owned = await demoModel.findOwned(demoId, req.user.user_id);
  if (!owned) throw notFound('作品不存在或无权修改');

  const audioFile = req.files?.audio?.[0];
  const coverFile = req.files?.cover?.[0];
  const fields = {};

  const hasContentChange =
    req.body.title !== undefined ||
    req.body.description !== undefined ||
    req.body.lyrics !== undefined ||
    req.body.category !== undefined ||
    req.body.tags !== undefined ||
    Boolean(audioFile) ||
    Boolean(coverFile);
  const hasStatusChange = pick(req.body, 'isPublic', 'is_public') !== undefined;

  if (!hasContentChange && !hasStatusChange) throw badRequest('没有需要修改的内容');

  const onlyStatusChange = !hasContentChange;
  if (!onlyStatusChange && owned.edit_count >= DEMO.MAX_EDIT_COUNT) {
    throw badRequest(`作品修改次数已用完（上限 ${DEMO.MAX_EDIT_COUNT} 次），仅可切换公开状态`);
  }

  if (req.body.title !== undefined) fields.title = requireString(sanitizeText(req.body.title), '作品标题', { max: DEMO.TITLE_MAX });
  if (req.body.description !== undefined) {
    fields.description = optionalString(sanitizeText(req.body.description), '作品简介', { max: DEMO.DESCRIPTION_MAX });
    await require('../services/sensitiveService').assertSafe(`${fields.title || ''} ${fields.description || ''}`, { scene: 'demo', userId: req.user.user_id, ip: req.ip });
  }
  if (req.body.lyrics !== undefined) fields.lyrics = optionalString(sanitizeText(req.body.lyrics), '歌词', { max: DEMO.LYRICS_MAX });
  if (req.body.category !== undefined) {
    const category = Number(req.body.category);
    assert([1, 2, 3].includes(category), '作品分类不合法');
    fields.category = category;
  }
  if (hasStatusChange) fields.is_public = parseBoolInt(pick(req.body, 'isPublic', 'is_public'), owned.is_public);
  if (pick(req.body, 'allowDownload', 'allow_download') !== undefined) {
    fields.allow_download = parseBoolInt(pick(req.body, 'allowDownload', 'allow_download'), owned.allow_download);
  }

  let audioReplaced = false;
  let audio = null;
  let cover = null;
  try {
    if (audioFile) {
      audio = await processAudio(audioFile, req.user.user_id);
      fields.audio_url = audio.url;
      fields.duration = audio.duration;
      fields.file_size = audio.size;
      audioReplaced = true;
    }
    if (coverFile) {
      cover = await processImage(coverFile, 'cover', req.user.user_id);
      fields.cover_url = cover.url;
      fields.cover_thumb_url = cover.thumbUrl;
    }
    if (!onlyStatusChange) fields.incrementEdit = true;

    await demoModel.update(demoId, fields);

    if (req.body.tags !== undefined) {
      const tags = normalizeTags(req.body.tags);
      const tagIds = tags.length ? await tagModel.findOrCreateMany(tags) : [];
      await tagModel.setDemoTags(demoId, tagIds);
    }

    if (audio) removeUploadByUrl(owned.audio_url);
    if (cover) {
      removeUploadByUrl(owned.cover_url);
      removeUploadByUrl(owned.cover_thumb_url);
    }
  } catch (err) {
    if (audio?.url) removeUploadByUrl(audio.url);
    if (cover?.url) removeUploadByUrl(cover.url);
    throw err;
  }

  const detailRow = await demoModel.findDetail(demoId, req.user.user_id);
  const demo = await attachTags(mapDemo(detailRow));
  return ok(
    res,
    { demo, audioReplaced, editLeft: demo.editLeft },
    audioReplaced ? '作品已更新，音频已替换' : '作品已更新'
  );
}

/* ------------------------------ 回收站 ------------------------------ */
async function remove(req, res) {
  const demoId = parseId(req.params.id, '作品ID');
  const owned = await demoModel.findOwned(demoId, req.user.user_id);
  if (!owned) throw notFound('作品不存在或已删除');
  await demoModel.softDelete(demoId);
  return ok(res, { recycleDays: DEMO.RECYCLE_DAYS }, `已移入回收站，${DEMO.RECYCLE_DAYS} 天内可恢复`);
}

async function recycleList(req, res) {
  const rows = await demoModel.listRecycle(req.user.user_id);
  return ok(res, { total: rows.length, list: rows.map(mapDemo) });
}

async function restore(req, res) {
  const demoId = parseId(req.params.id, '作品ID');
  const owned = await demoModel.findAnyOwned(demoId, req.user.user_id);
  if (!owned || owned.is_deleted !== 1) throw notFound('回收站中没有该作品');
  if (recycleDaysLeft(owned.delete_time, DEMO.RECYCLE_DAYS) <= 0) throw badRequest('已超过恢复期限，作品等待清理');
  await demoModel.restore(demoId);
  return ok(res, null, '作品已恢复');
}

async function permanentDelete(req, res) {
  const demoId = parseId(req.params.id, '作品ID');
  const owned = await demoModel.findAnyOwned(demoId, req.user.user_id);
  if (!owned || owned.is_deleted !== 1) throw badRequest('请先删除作品再执行永久删除');
  await demoModel.permanentDelete(demoId);
  removeUploadByUrl(owned.audio_url);
  removeUploadByUrl(owned.cover_url);
  return ok(res, null, '作品已永久删除');
}

/* ------------------------------ 私密分享 ------------------------------ */
async function createShare(req, res) {
  const demoId = parseId(req.params.id, '作品ID');
  const owned = await demoModel.findOwned(demoId, req.user.user_id);
  if (!owned) throw notFound('作品不存在或无权分享');

  const expireDays = Number(req.body.expireDays ?? SHARE.DEFAULT_EXPIRE_DAYS);
  assert([0, ...SHARE.EXPIRE_DAYS_OPTIONS].includes(expireDays), '有效期不合法');

  const shareKey = crypto.randomBytes(24).toString('hex'); // 48 位
  const expireAt = expireDays === 0 ? null : new Date(Date.now() + expireDays * DAY_MS);
  await shareModel.setShare(demoId, shareKey, expireAt);

  return ok(
    res,
    {
      shareKey,
      expireDays,
      permanent: expireDays === 0,
      expireAt: toIso(expireAt),
      shareUrl: `/share/${shareKey}`,
    },
    '分享链接已生成'
  );
}

async function getShare(req, res) {
  const demoId = parseId(req.params.id, '作品ID');
  const owned = await demoModel.findOwned(demoId, req.user.user_id);
  if (!owned) throw notFound('作品不存在或无权访问');
  const expireAt = owned.share_expire;
  return ok(res, {
    shareKey: owned.share_key || null,
    expireAt: toIso(expireAt),
    permanent: Boolean(owned.share_key) && !expireAt,
    active: Boolean(owned.share_key) && (!expireAt || new Date(expireAt).getTime() > Date.now()),
  });
}

async function revokeShare(req, res) {
  const demoId = parseId(req.params.id, '作品ID');
  const owned = await demoModel.findOwned(demoId, req.user.user_id);
  if (!owned) throw notFound('作品不存在或无权操作');
  if (!owned.share_key) throw badRequest('当前没有可撤销的分享链接');
  await shareModel.clearShare(demoId);
  return ok(res, null, '分享链接已撤销');
}

/** 登录用户通过分享密钥访问 */
async function accessShare(req, res) {
  const key = String(req.params.key || '').trim();
  if (!/^[a-f0-9]{32,64}$/.test(key)) throw badRequest('分享链接不合法');

  const row = await shareModel.findByKey(key);
  if (!row) throw notFound('分享链接已失效或已撤销');

  return ok(res, {
    demoId: row.demo_id,
    title: row.title,
    description: row.description,
    lyrics: row.lyrics,
    category: row.category,
    categoryLabel: DEMO.CATEGORY_LABELS[row.category] || '未分类',
    coverUrl: signMediaUrl(row.cover_url || DEFAULT_COVER),
    audioUrl: signMediaUrl(row.audio_url),
    duration: row.duration,
    playCount: row.play_count,
    collectCount: row.collect_count,
    allowDownload: row.allow_download === 1,
    isPublic: row.is_public === 1,
    shareKey: key,
    expireAt: toIso(row.share_expire),
    createdAt: toIso(row.created_at),
    author: { userId: row.user_id, nickname: row.author_nickname, avatar: signMediaUrl(row.author_avatar), banned: Number(row.author_status) === 2 },
  });
}

/** 批量查询作品可用性（播放队列灰显） */
async function availability(req, res) {
  const ids = String(req.query.ids || '')
    .split(',')
    .map((v) => Number(v))
    .filter((v) => Number.isInteger(v) && v > 0)
    .slice(0, 100);
  if (!ids.length) return ok(res, {});

  const rows = await demoModel.listByIds(ids, req.user.user_id);
  const result = {};
  for (const id of ids) result[id] = false;
  for (const row of rows) {
    result[row.demo_id] = row.is_deleted === 0 && (row.is_public === 1 || row.user_id === req.user.user_id);
  }
  return ok(res, result);
}

/** 下载地址（签名 + 权限校验） */
async function download(req, res) {
  const demoId = parseId(req.params.id, '作品ID');
  const row = await demoModel.findDetail(demoId, req.user.user_id);
  if (!row) throw notFound('作品不存在或无权访问');
  if (row.allow_download !== 1) throw forbidden('该作品未开放下载');
  const playable = row.is_deleted === 0 && (row.is_public === 1 || row.is_owner === 1);
  if (!playable) throw forbidden('作品当前不可用');
  return ok(res, { url: `${signMediaUrl(row.audio_url)}&download=1`, filename: row.title });
}

module.exports = {
  publish,
  list,
  listMine,
  detail,
  reportPlay,
  update,
  toggleStatus,
  remove,
  recycleList,
  restore,
  permanentDelete,
  createShare,
  getShare,
  revokeShare,
  accessShare,
  availability,
  download,
};
