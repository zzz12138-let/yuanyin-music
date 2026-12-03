/** v0.25 创作手记：随作品可见性，不进入列表/搜索。 */
const { ok, badRequest, forbidden, notFound } = require('../utils/http');
const { parseId, requireString } = require('../utils/validate');
const { JOURNAL_CONTENT_MAX, JOURNAL_IMAGE_MAX } = require('../utils/constants');
const { sanitizeText } = require('../utils/sanitize');
const { signMediaUrl } = require('../utils/mediaSign');
const { toIso } = require('../utils/datetime');
const sensitiveService = require('../services/sensitiveService');
const metrics = require('../services/metricsService');
const demoModel = require('../models/demoModel');
const journalModel = require('../models/journalModel');

function parseImages(value) {
  let list = [];
  if (Array.isArray(value)) list = value;
  else if (typeof value === 'string' && value.trim().startsWith('[')) {
    try { list = JSON.parse(value); } catch { throw badRequest('配图格式不正确'); }
  } else if (typeof value === 'string' && value.trim()) list = [value.trim()];
  if (!Array.isArray(list)) throw badRequest('配图格式不正确');
  list = list.map((item) => String(item || '').trim()).filter(Boolean);
  if (list.length > JOURNAL_IMAGE_MAX) throw badRequest(`创作手记最多 ${JOURNAL_IMAGE_MAX} 张配图`);
  if (list.some((item) => !/^\/uploads\/(cover|avatar)\//.test(item))) throw badRequest('配图路径不合法');
  return [...new Set(list)];
}
function map(row) {
  return {
    demoId: Number(row.demo_id),
    content: row.content,
    images: row.images ? (() => { try { return JSON.parse(row.images).map(signMediaUrl); } catch { return []; } })() : [],
    updatedAt: toIso(row.updated_at),
  };
}
async function get(req, res) {
  const demoId = parseId(req.params.id, '作品ID');
  const demo = await demoModel.findDetail(demoId, req.user.user_id);
  if (!demo) throw notFound('作品不存在或无权访问');
  const row = await journalModel.find(demoId);
  return ok(res, row ? map(row) : null);
}
async function save(req, res) {
  const demoId = parseId(req.params.id, '作品ID');
  const demo = await demoModel.findOwned(demoId, req.user.user_id);
  if (!demo) throw notFound('作品不存在或无权编辑');
  const content = requireString(sanitizeText(req.body.content), '创作手记', { max: JOURNAL_CONTENT_MAX });
  const images = parseImages(req.body.images);
  await sensitiveService.assertSafe(content, { scene: 'journal', userId: req.user.user_id, ip: req.ip });
  await journalModel.upsert(demoId, content, JSON.stringify(images));
  await metrics.record('journal_save');
  return ok(res, map(await journalModel.find(demoId)), '创作手记已保存');
}
async function remove(req, res) {
  const demoId = parseId(req.params.id, '作品ID');
  const demo = await demoModel.findOwned(demoId, req.user.user_id);
  if (!demo) throw notFound('作品不存在或无权编辑');
  await journalModel.remove(demoId);
  return ok(res, null, '创作手记已删除');
}
module.exports = { get, save, remove };
