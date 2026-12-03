/** v0.25 作品版本接口：作者追加版本、公开试听、软删除。 */
const { ok, badRequest, forbidden, notFound } = require('../utils/http');
const { parseId, requireString, optionalString, assert } = require('../utils/validate');
const { VERSION_MAX_PER_DEMO, VERSION_NOTE_MAX } = require('../utils/constants');
const { processAudio, safeUnlink } = require('../utils/uploadService');
const { removeUploadByUrl } = require('../utils/fileCleanup');
const { signMediaUrl } = require('../utils/mediaSign');
const { toIso } = require('../utils/datetime');
const { sanitizeText } = require('../utils/sanitize');
const sensitiveService = require('../services/sensitiveService');
const social = require('../services/socialService');
const metrics = require('../services/metricsService');
const demoModel = require('../models/demoModel');
const versionModel = require('../models/versionModel');

function mapVersion(row, virtual = false) {
  return {
    versionId: row.version_id || null,
    versionNo: Number(row.version_no),
    audioUrl: signMediaUrl(row.audio_url),
    duration: Number(row.duration_sec || 0),
    fileSize: Number(row.file_size || 0),
    note: row.change_note || '',
    createdAt: toIso(row.created_at),
    virtual,
  };
}

async function detail(req, res) {
  const demoId = parseId(req.params.id, '作品ID');
  const demo = await demoModel.findDetail(demoId, req.user.user_id);
  if (!demo) throw notFound('作品不存在或无权访问');
  const rows = await versionModel.list(demoId);
  const list = rows.map((row) => mapVersion(row));
  if (!list.some((item) => item.versionNo === 1)) {
    list.push(mapVersion({
      version_no: 1,
      audio_url: demo.audio_url,
      duration_sec: demo.duration,
      file_size: demo.file_size,
      created_at: demo.created_at,
      change_note: '首版',
    }, true));
  }
  list.sort((a, b) => b.versionNo - a.versionNo);
  return ok(res, {
    currentVersion: Number(demo.current_version || 1),
    list,
  });
}

async function create(req, res) {
  const demoId = parseId(req.params.id, '作品ID');
  const demo = await demoModel.findOwned(demoId, req.user.user_id);
  if (!demo) throw notFound('作品不存在或无权操作');
  await social.canPublish(req.user.user_id);
  if ((await versionModel.activeCount(demoId)) >= VERSION_MAX_PER_DEMO - 1) {
    throw badRequest(`每个作品最多保留 ${VERSION_MAX_PER_DEMO} 个版本，请先删除旧版本`);
  }
  const file = req.files?.audio?.[0];
  if (!file) throw badRequest('请上传新版本音频');
  const note = optionalString(sanitizeText(req.body.note ?? req.body.changeNote ?? ''), '更新说明', { max: VERSION_NOTE_MAX }) || '';
  await sensitiveService.assertSafe(note, { scene: 'version', userId: req.user.user_id, ip: req.ip });

  let audio = null;
  try {
    audio = await processAudio(file, req.user.user_id);
    const versionNo = (await versionModel.maxVersionNo(demoId)) + 1;
    const versionId = await versionModel.create(demoId, {
      versionNo,
      audioUrl: audio.url,
      fileSize: audio.size,
      durationSec: audio.duration,
      changeNote: note,
    });
    await metrics.record('version_create');
    return ok(res, {
      versionId,
      versionNo,
      audioUrl: signMediaUrl(audio.url),
      duration: audio.duration,
      note,
      currentVersion: versionNo,
    }, '新版本已发布');
  } catch (err) {
    if (audio?.url) removeUploadByUrl(audio.url);
    throw err;
  } finally {
    safeUnlink(file?.path);
  }
}

async function play(req, res) {
  const demoId = parseId(req.params.id, '作品ID');
  const versionNo = parseId(req.params.vid, '版本号');
  const demo = await demoModel.findDetail(demoId, req.user.user_id);
  if (!demo) throw notFound('作品不存在或无权访问');
  let row = await versionModel.findByNo(demoId, versionNo);
  if (!row) {
    if (versionNo === 1) {
      return ok(res, { versionNo: 1, audioUrl: signMediaUrl(demo.audio_url), duration: demo.duration, virtual: true });
    }
    throw notFound('版本不存在');
  }
  if (demo.is_deleted !== 0 || demo.is_blocked === 1 || (demo.is_public !== 1 && demo.is_owner !== 1)) {
    throw forbidden('作品当前不可播放');
  }
  return ok(res, { versionNo: row.version_no, audioUrl: signMediaUrl(row.audio_url), duration: row.duration_sec });
}

async function remove(req, res) {
  const demoId = parseId(req.params.id, '作品ID');
  const versionId = parseId(req.params.vid, '版本ID');
  const demo = await demoModel.findOwned(demoId, req.user.user_id);
  if (!demo) throw notFound('作品不存在或无权操作');
  const row = await versionModel.findById(demoId, versionId);
  if (!row) throw notFound('版本不存在');
  await versionModel.softDelete(versionId);
  if (Number(demo.current_version) === Number(row.version_no)) {
    await versionModel.setCurrent(demoId, await versionModel.latestActiveNo(demoId));
  }
  await metrics.record('version_delete');
  return ok(res, null, '版本已删除');
}

module.exports = { detail, create, play, remove };
