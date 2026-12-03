/**
 * 歌单：创建、列表、详情、曲目增删排序、歌单收藏、30天冷静期删除。
 */
const playlistModel = require('../models/playlistModel');
const demoModel = require('../models/demoModel');
const { ok, badRequest, forbidden, notFound } = require('../utils/http');
const { validatePlaylistTitle, requireString, optionalString, parseId, parseBoolInt, parsePage, assert } = require('../utils/validate');
const { PLAYLIST } = require('../utils/constants');
const { mapPlaylist, mapPlaylistItem } = require('../utils/mappers');
const { recycleText, recycleDaysLeft } = require('../utils/time');
const settingService = require('../services/settingService');

function pagination(page, pageSize, total) {
  return { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

async function create(req, res) {
  if (!(await settingService.isEnabled('interaction_enabled'))) {
    throw forbidden('互动功能暂时关闭，先安静听会儿歌吧');
  }
  const title = validatePlaylistTitle(req.body.title);
  const description = optionalString(req.body.description, '歌单简介', { max: PLAYLIST.DESCRIPTION_MAX });
  // 歌单默认私密，由用户主动切换公开
  const isPublic = parseBoolInt(req.body.isPublic, 0);
  const playlistId = await playlistModel.create({ userId: req.user.user_id, title, description, isPublic });
  const playlist = await playlistModel.findById(playlistId);
  return ok(res, mapPlaylist(playlist), '歌单创建成功');
}

async function list(req, res) {
  const scope = String(req.query.scope || 'mine');
  if (scope === 'mine') {
    const rows = await playlistModel.listMine(req.user.user_id);
    return ok(res, { total: rows.length, list: rows.map(mapPlaylist) });
  }
  const { page, pageSize, offset } = parsePage(req.query, PLAYLIST.PAGE_SIZE);
  const [rows, total] = await Promise.all([
    playlistModel.listPublic({ pageSize, offset, excludeUserId: req.user.user_id }),
    playlistModel.countPublic(req.user.user_id),
  ]);
  return ok(res, { total, list: rows.map(mapPlaylist), page, pageSize });
}

async function detail(req, res) {
  const playlistId = parseId(req.params.id, '歌单ID');
  const playlist = await playlistModel.findById(playlistId);
  if (!playlist || playlist.is_deleted !== 0) throw notFound('歌单不存在');
  const isOwner = playlist.user_id === req.user.user_id;
  if (playlist.is_public !== 1 && !isOwner) throw forbidden('该歌单为私密歌单');

  const items = await playlistModel.listItems(playlistId, req.user.user_id);
  return ok(res, {
    ...mapPlaylist(playlist),
    isOwner,
    isCollected: await playlistModel.isCollected(req.user.user_id, playlistId),
    items: items.map(mapPlaylistItem),
  });
}

async function addItem(req, res) {
  if (!(await settingService.isEnabled('interaction_enabled'))) {
    throw forbidden('互动功能暂时关闭，先安静听会儿歌吧');
  }
  const playlistId = parseId(req.params.id, '歌单ID');
  const demoId = parseId(req.body.demoId, '作品ID');
  const playlist = await playlistModel.findById(playlistId);
  if (!playlist || playlist.is_deleted !== 0) throw notFound('歌单不存在');
  if (playlist.user_id !== req.user.user_id) throw forbidden('只能编辑自己的歌单');

  const demo = await demoModel.findDetail(demoId, req.user.user_id);
  if (!demo || demo.is_deleted === 1) throw badRequest('作品不存在或已下架');

  const added = await playlistModel.addItem(playlistId, demoId);
  return ok(res, { added }, added ? '已添加到歌单' : '该作品已在歌单中');
}

async function removeItem(req, res) {
  if (!(await settingService.isEnabled('interaction_enabled'))) {
    throw forbidden('互动功能暂时关闭，先安静听会儿歌吧');
  }
  const playlistId = parseId(req.params.id, '歌单ID');
  const demoId = parseId(req.params.demoId, '作品ID');
  const playlist = await playlistModel.findById(playlistId);
  if (!playlist || playlist.is_deleted !== 0) throw notFound('歌单不存在');
  if (playlist.user_id !== req.user.user_id) throw forbidden('只能编辑自己的歌单');

  const removed = await playlistModel.removeItem(playlistId, demoId);
  if (!removed) throw notFound('歌单中没有该作品');
  return ok(res, null, '已从歌单移除');
}

async function reorder(req, res) {
  const playlistId = parseId(req.params.id, '歌单ID');
  const playlist = await playlistModel.findById(playlistId);
  if (!playlist || playlist.is_deleted !== 0) throw notFound('歌单不存在');
  if (playlist.user_id !== req.user.user_id) throw forbidden('只能编辑自己的歌单');

  const raw = req.body.demoIds;
  assert(Array.isArray(raw) && raw.length > 0, '请提供排序后的作品ID列表');
  const demoIds = raw.map((v) => Number(v)).filter((v) => Number.isInteger(v) && v > 0);
  const current = await playlistModel.listItems(playlistId, req.user.user_id);
  const currentIds = current.map((item) => item.demo_id);
  assert(demoIds.length === currentIds.length, '排序列表与歌单内容不一致');
  assert(demoIds.every((id) => currentIds.includes(id)), '排序列表包含非本歌单的作品');

  await playlistModel.reorder(playlistId, demoIds);
  return ok(res, null, '排序已保存');
}

async function collectToggle(req, res) {
  if (!(await settingService.isEnabled('interaction_enabled'))) {
    throw forbidden('互动功能暂时关闭，先安静听会儿歌吧');
  }
  const playlistId = parseId(req.params.id, '歌单ID');
  const playlist = await playlistModel.findById(playlistId);
  if (!playlist || playlist.is_deleted !== 0) throw notFound('歌单不存在');
  if (playlist.is_public !== 1 && playlist.user_id !== req.user.user_id) throw forbidden('该歌单为私密歌单');
  if (playlist.user_id === req.user.user_id) throw badRequest('不能收藏自己的歌单');

  const collected = await playlistModel.isCollected(req.user.user_id, playlistId);
  if (collected) await playlistModel.removeCollect(req.user.user_id, playlistId);
  else await playlistModel.addCollect(req.user.user_id, playlistId);

  const latest = await playlistModel.findById(playlistId);
  return ok(res, { collected: !collected, collectCount: latest.collect_count }, collected ? '已取消收藏' : '已收藏歌单');
}

async function remove(req, res) {
  const playlistId = parseId(req.params.id, '歌单ID');
  const playlist = await playlistModel.findById(playlistId);
  if (!playlist || playlist.is_deleted !== 0) throw notFound('歌单不存在');
  if (playlist.user_id !== req.user.user_id) throw forbidden('只能删除自己的歌单');

  await playlistModel.softDelete(playlistId);
  return ok(res, { recycleDays: PLAYLIST.RECYCLE_DAYS }, `歌单已删除，${PLAYLIST.RECYCLE_DAYS} 天内可恢复`);
}

async function restore(req, res) {
  const playlistId = parseId(req.params.id, '歌单ID');
  const playlist = await playlistModel.findById(playlistId);
  if (!playlist || playlist.is_deleted !== 1) throw notFound('回收站中没有该歌单');
  if (playlist.user_id !== req.user.user_id) throw forbidden('只能恢复自己的歌单');
  if (recycleDaysLeft(playlist.delete_time, PLAYLIST.RECYCLE_DAYS) <= 0) {
    throw badRequest(recycleText(playlist.delete_time, PLAYLIST.RECYCLE_DAYS));
  }
  await playlistModel.restore(playlistId);
  return ok(res, null, '歌单已恢复');
}

module.exports = { create, list, detail, addItem, removeItem, reorder, collectToggle, remove, restore };
