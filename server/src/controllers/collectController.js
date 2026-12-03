/**
 * 收藏：作品收藏 / 取消收藏、我的收藏列表。
 */
const demoModel = require('../models/demoModel');
const { ok, notFound, badRequest, forbidden } = require('../utils/http');
const { parseId, parsePage } = require('../utils/validate');
const { DEMO } = require('../utils/constants');
const { mapDemo } = require('../utils/mappers');
const { toIso } = require('../utils/datetime');
const settingService = require('../services/settingService');
const noteModel = require('../models/noteModel');

async function toggle(req, res) {
  if (!(await settingService.isEnabled('interaction_enabled'))) {
    throw forbidden('互动功能暂时关闭，先安静听会儿歌吧');
  }
  const demoId = parseId(req.params.id, '作品ID');
  const row = await demoModel.findDetail(demoId, req.user.user_id);
  if (!row) throw notFound('作品不存在或无权访问');
  if (row.is_deleted === 1) throw badRequest('作品已下架，无法收藏');

  const collected = await demoModel.isCollected(req.user.user_id, demoId);
  if (collected) {
    await demoModel.removeCollect(req.user.user_id, demoId);
    await demoModel.incrementCollect(demoId, -1);
    await noteModel.detach(req.user.user_id, demoId);
  } else {
    await demoModel.addCollect(req.user.user_id, demoId);
    await demoModel.incrementCollect(demoId, 1);
    await noteModel.attach(req.user.user_id, demoId);
  }

  const detail = await demoModel.findDetail(demoId, req.user.user_id);
  return ok(
    res,
    { collected: !collected, collectCount: detail ? detail.collect_count : 0 },
    collected ? '已取消收藏' : '已收藏'
  );
}

async function list(req, res) {
  const { page, pageSize, offset } = parsePage(req.query, DEMO.PAGE_SIZE, DEMO.PAGE_SIZE_MAX);
  const [rows, total] = await Promise.all([
    demoModel.listCollects(req.user.user_id, { pageSize, offset }),
    demoModel.countCollects(req.user.user_id),
  ]);
  return ok(res, {
    total,
    list: rows.map((row) => ({ ...mapDemo(row), collectedAt: toIso(row.collected_at) })),
    page,
    pageSize,
  });
}

module.exports = { toggle, list };
