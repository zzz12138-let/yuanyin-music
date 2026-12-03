/** v0.25 收藏备注接口。 */
const { ok, badRequest, notFound } = require('../utils/http');
const { parseId, requireString } = require('../utils/validate');
const { NOTE_CONTENT_MAX } = require('../utils/constants');
const { sanitizeText } = require('../utils/sanitize');
const { signMediaUrl } = require('../utils/mediaSign');
const { toIso } = require('../utils/datetime');
const demoModel = require('../models/demoModel');
const noteModel = require('../models/noteModel');

function map(row) {
  const available = Number(row.is_deleted) === 0 && Number(row.is_public) === 1 && Number(row.is_blocked) === 0;
  return {
    id: Number(row.id),
    demoId: Number(row.demo_id),
    content: row.content,
    collected: Number(row.collected) === 1,
    available,
    detached: Boolean(row.detached_at),
    updatedAt: toIso(row.updated_at),
    demo: {
      demoId: Number(row.demo_id),
      title: row.title,
      coverUrl: signMediaUrl(row.cover_url),
      audioUrl: signMediaUrl(row.audio_url),
      duration: row.duration,
    },
  };
}

async function save(req, res) {
  const demoId = parseId(req.body.demoId, '作品ID');
  const content = requireString(sanitizeText(req.body.content), '备注', { max: NOTE_CONTENT_MAX });
  const collected = await demoModel.isCollected(req.user.user_id, demoId);
  if (!collected) throw badRequest('先收藏作品，才能写下备注');
  await noteModel.upsert(req.user.user_id, demoId, content);
  const row = await noteModel.get(req.user.user_id, demoId);
  return ok(res, { note: row ? { demoId, content, updatedAt: toIso(row.updated_at) } : null }, '备注已保存');
}

async function list(req, res) {
  const keyword = String(req.query.keyword || '').trim().slice(0, 50);
  const rows = await noteModel.list(req.user.user_id, keyword);
  return ok(res, { list: rows.map(map), total: rows.length, keyword });
}

async function remove(req, res) {
  const demoId = parseId(req.params.demoId, '作品ID');
  await noteModel.remove(req.user.user_id, demoId);
  return ok(res, null, '备注已删除');
}

module.exports = { save, list, remove };
