/**
 * v0.23 个人作品合集：默认私密，最多 10 个，仅收纳本人公开作品。
 */
const collectionModel = require('../models/collectionModel');
const db = require('../config/db');
const sensitiveService = require('../services/sensitiveService');
const { signMediaUrl } = require('../utils/mediaSign');
const { ok, badRequest, forbidden, notFound } = require('../utils/http');
const { parseId, requireString, optionalString, assert } = require('../utils/validate');
const { recycleDaysLeft } = require('../utils/time');
const crypto = require('crypto');

const MAX_COLLECTIONS = 10;

function parsePublic(value, fallback = false) {
  if (value === undefined) return fallback;
  return value === true || value === 1 || value === '1' || value === 'true';
}

function mapCollection(row) {
  const cover = row.cover_url || row.auto_cover || null;
  const banned = Number(row.delete_status) === 2;
  return {
    collectionId: row.collection_id,
    userId: row.user_id,
    title: row.title,
    description: row.description || '',
    coverUrl: signMediaUrl(cover),
    coverPath: cover || null,
    isPublic: Number(row.is_public) === 1,
    itemCount: Number(row.item_count || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at || null,
    trashDaysLeft: row.deleted_at ? recycleDaysLeft(row.deleted_at, 30) : 0,
    shareExpiresAt: row.share_expires_at || null,
    author: {
      userId: row.user_id,
      nickname: banned ? '已封禁用户' : row.nickname || row.author_nickname,
      avatar: signMediaUrl(row.avatar || row.author_avatar),
      banned,
    },
  };
}

function mapItem(row) {
  const available = Number(row.is_deleted) === 0 && Number(row.is_public) === 1 && Number(row.is_blocked) === 0;
  return {
    demoId: row.demo_id,
    title: row.title,
    coverUrl: signMediaUrl(row.cover_url),
    audioUrl: signMediaUrl(row.audio_url),
    duration: row.duration,
    category: row.category,
    available,
    ownerId: row.user_id,
    addedAt: row.added_at,
    sortOrder: row.sort_order,
  };
}

async function mine(req, res) {
  const rows = await collectionModel.listByUser(req.user.user_id);
  return ok(res, { list: rows.map(mapCollection), total: rows.length });
}

async function userCollections(req, res) {
  const userId = parseId(req.params.userId, '用户ID');
  const rows = await collectionModel.listByUser(userId, { publicOnly: Number(userId) !== Number(req.user.user_id) });
  return ok(res, { list: rows.map(mapCollection), total: rows.length });
}

async function trash(req, res) {
  const rows = await collectionModel.listTrash(req.user.user_id);
  return ok(res, { list: rows.map(mapCollection), total: rows.length });
}

async function detail(req, res) {
  const collection = await collectionModel.findById(parseId(req.params.id, '合集ID'));
  if (!collection || collection.deleted_at) throw notFound('合集不存在');
  const isOwner = Number(collection.user_id) === Number(req.user.user_id);
  if (!isOwner && Number(collection.is_public) !== 1) throw forbidden('这个合集仅作者本人可见');
  let rows = await collectionModel.items(collection.collection_id);
  if (!isOwner) rows = rows.filter((row) => mapItem(row).available);
  return ok(res, {
    ...mapCollection(collection),
    isOwner,
    items: rows.map(mapItem),
  });
}

async function create(req, res) {
  if ((await collectionModel.countByUser(req.user.user_id)) >= MAX_COLLECTIONS) {
    throw badRequest(`最多创建 ${MAX_COLLECTIONS} 个合集`);
  }
  const title = requireString(req.body.title, '合集标题', { min: 1, max: 50 });
  const description = optionalString(req.body.description, '合集简介', { max: 200 }) || '';
  await sensitiveService.assertSafe(`${title} ${description}`, { scene: 'collection', userId: req.user.user_id, ip: req.ip });
  const collectionId = await collectionModel.create({
    userId: req.user.user_id,
    title,
    description,
    coverUrl: normalizeCover(req.body.coverUrl),
    isPublic: parsePublic(req.body.isPublic, false),
  });
  return ok(res, { collectionId }, '合集已创建');
}

async function update(req, res) {
  const collection = await collectionModel.findById(parseId(req.params.id, '合集ID'));
  if (!collection) throw notFound('合集不存在');
  if (Number(collection.user_id) !== Number(req.user.user_id)) throw forbidden('只能编辑自己的合集');
  const title = requireString(req.body.title, '合集标题', { min: 1, max: 50 });
  const description = optionalString(req.body.description, '合集简介', { max: 200 }) || '';
  await sensitiveService.assertSafe(`${title} ${description}`, { scene: 'collection', userId: req.user.user_id, ip: req.ip });
  if (collection.deleted_at) throw notFound('合集不存在');
  const isPublic = parsePublic(req.body.isPublic, Number(collection.is_public) === 1);
  await collectionModel.update(collection.collection_id, {
    title,
    description,
    coverUrl: normalizeCover(req.body.coverUrl),
    isPublic,
  });
  if (isPublic) await collectionModel.clearShare(collection.collection_id);
  return ok(res, null, '合集已更新');
}

async function remove(req, res) {
  const collection = await collectionModel.findById(parseId(req.params.id, '合集ID'));
  if (!collection) throw notFound('合集不存在');
  if (Number(collection.user_id) !== Number(req.user.user_id)) throw forbidden('只能删除自己的合集');
  if (collection.deleted_at) throw badRequest('合集已经在回收站');
  await collectionModel.remove(collection.collection_id);
  return ok(res, null, '合集已移入回收站，30 天内可恢复；原作品不受影响');
}

async function restore(req, res) {
  const collection = await collectionModel.findById(parseId(req.params.id, '合集ID'));
  if (!collection) throw notFound('合集不存在');
  if (Number(collection.user_id) !== Number(req.user.user_id)) throw forbidden('只能恢复自己的合集');
  if (!collection.deleted_at) throw badRequest('这个合集不在回收站');
  if (recycleDaysLeft(collection.deleted_at, 30) <= 0) {
    await collectionModel.permanentDelete(collection.collection_id);
    throw badRequest('已超过 30 天恢复期，合集已被永久清理');
  }
  await collectionModel.restore(collection.collection_id);
  return ok(res, { collectionId: collection.collection_id }, '合集已恢复');
}

async function permanentRemove(req, res) {
  const collection = await collectionModel.findById(parseId(req.params.id, '合集ID'));
  if (!collection) throw notFound('合集不存在');
  if (Number(collection.user_id) !== Number(req.user.user_id)) throw forbidden('只能永久删除自己的合集');
  if (!collection.deleted_at) throw badRequest('请先把合集移入回收站');
  await collectionModel.permanentDelete(collection.collection_id);
  return ok(res, null, '合集已永久删除，创建名额已释放');
}

function shareExpiry(days) {
  const value = Number(days);
  if (![0, 1, 7, 30].includes(value)) throw badRequest('分享有效期不正确');
  if (!value) return null;
  return new Date(Date.now() + value * 24 * 60 * 60 * 1000);
}

async function createShare(req, res) {
  const collection = await collectionModel.findById(parseId(req.params.id, '合集ID'));
  if (!collection || collection.deleted_at) throw notFound('合集不存在');
  if (Number(collection.user_id) !== Number(req.user.user_id)) throw forbidden('只能分享自己的合集');
  if (Number(collection.is_public) === 1) throw badRequest('公开合集无需生成分享链接');
  const expiresAt = shareExpiry(req.body.days);
  const shareKey = crypto.randomBytes(24).toString('hex');
  await collectionModel.setShare(collection.collection_id, shareKey, expiresAt);
  return ok(res, {
    shareKey,
    sharePath: `/collection/share/${shareKey}`,
    expiresAt,
  }, '分享链接已生成');
}

async function getShare(req, res) {
  const collection = await collectionModel.findById(parseId(req.params.id, '合集ID'));
  if (!collection || collection.deleted_at) throw notFound('合集不存在');
  if (Number(collection.user_id) !== Number(req.user.user_id)) throw forbidden('只能查看自己的分享');
  return ok(res, {
    shareKey: collection.share_key || null,
    sharePath: collection.share_key ? `/collection/share/${collection.share_key}` : null,
    expiresAt: collection.share_expires_at || null,
  });
}

async function revokeShare(req, res) {
  const collection = await collectionModel.findById(parseId(req.params.id, '合集ID'));
  if (!collection || collection.deleted_at) throw notFound('合集不存在');
  if (Number(collection.user_id) !== Number(req.user.user_id)) throw forbidden('只能撤销自己的分享');
  await collectionModel.clearShare(collection.collection_id);
  return ok(res, null, '分享链接已撤销');
}

async function shared(req, res) {
  const invalid = () => notFound('该分享链接已失效');
  const key = String(req.params.key || '');
  if (!/^[a-f0-9]{48}$/.test(key)) throw invalid();
  const collection = await collectionModel.findByShareKey(key);
  if (!collection || collection.deleted_at || Number(collection.is_public) === 1) throw invalid();
  if (collection.share_expires_at && new Date(collection.share_expires_at).getTime() <= Date.now()) throw invalid();
  const rows = (await collectionModel.items(collection.collection_id)).filter((row) => mapItem(row).available);
  return ok(res, {
    ...mapCollection(collection),
    isOwner: false,
    shared: true,
    shareKey: key,
    items: rows.map(mapItem),
  });
}

async function addItem(req, res) {
  const collection = await collectionModel.findById(parseId(req.params.id, '合集ID'));
  if (!collection || collection.deleted_at) throw notFound('合集不存在');
  if (Number(collection.user_id) !== Number(req.user.user_id)) throw forbidden('只能管理自己的合集');
  const demoId = parseId(req.body.demoId, '作品ID');
  const rows = await db.query(
    'SELECT 1 FROM music_demo WHERE demo_id = ? AND user_id = ? AND is_public = 1 AND is_deleted = 0 AND is_blocked = 0 LIMIT 1',
    [demoId, req.user.user_id]
  );
  assert(rows.length, '只能添加自己公开的作品');
  if (await collectionModel.findItem(collection.collection_id, demoId)) throw badRequest('作品已在合集中');
  await collectionModel.addItem(collection.collection_id, demoId);
  return ok(res, null, '已加入合集');
}

async function removeItem(req, res) {
  const collection = await collectionModel.findById(parseId(req.params.id, '合集ID'));
  if (!collection || collection.deleted_at) throw notFound('合集不存在');
  if (Number(collection.user_id) !== Number(req.user.user_id)) throw forbidden('只能管理自己的合集');
  await collectionModel.removeItem(collection.collection_id, parseId(req.params.demoId, '作品ID'));
  return ok(res, null, '已移出合集');
}

async function order(req, res) {
  const collection = await collectionModel.findById(parseId(req.params.id, '合集ID'));
  if (!collection || collection.deleted_at) throw notFound('合集不存在');
  if (Number(collection.user_id) !== Number(req.user.user_id)) throw forbidden('只能管理自己的合集');
  assert(Array.isArray(req.body.demoIds), '排序参数不正确');
  const demoIds = req.body.demoIds.map((id) => parseId(id, '作品ID'));
  await collectionModel.reorder(collection.collection_id, demoIds);
  return ok(res, null, '排序已更新');
}

function normalizeCover(value) {
  if (value === undefined || value === null || value === '') return null;
  const cover = String(value);
  assert(cover.startsWith('/uploads/'), '封面地址不正确');
  return cover.slice(0, 255);
}

module.exports = {
  mine,
  userCollections,
  trash,
  detail,
  shared,
  create,
  update,
  remove,
  restore,
  permanentRemove,
  createShare,
  getShare,
  revokeShare,
  addItem,
  removeItem,
  order,
};
