/**
 * 站长管理后台（v0.11）：
 * 用户 / 作品管理、举报预留、全局开关、管理员操作留痕。
 */
const userModel = require('../models/userModel');
const demoModel = require('../models/demoModel');
const reportModel = require('../models/reportModel');
const adminLogModel = require('../models/adminLogModel');
const settingService = require('../services/settingService');
const { hashPassword } = require('../utils/password');
const { ok, badRequest, forbidden, notFound } = require('../utils/http');
const { parseId, parsePage, parseBoolInt, validatePassword, assert } = require('../utils/validate');
const { DEMO, VERSION } = require('../utils/constants');
const { mapUser, mapDemo } = require('../utils/mappers');
const { removeUploadByUrl } = require('../utils/fileCleanup');
const social = require('../services/socialService');
const db = require('../config/db');
const fs = require('fs');
const path = require('path');
const env = require('../config/env');
const sensitiveService = require('../services/sensitiveService');
const logger = require('../utils/logger');
const rateLimitStore = require('../utils/rateLimitStore');
const idempotency = require('../middlewares/idempotency');
const notificationModel = require('../models/notificationModel');
const quizModel = require('../models/quizModel');
const features = require('../utils/features');
const aiService = require('../services/aiService');
const cleanupService = require('../services/cleanupService');
const fsp = fs.promises;

const pageResult = (total, list, page, pageSize) => ({ total, list, page, pageSize });

/* ------------------------------ 用户 ------------------------------ */
async function listUsers(req, res) {
  const { page, pageSize, offset } = parsePage(req.query, 20, 100);
  const status = req.query.status === '' || req.query.status === undefined ? null : Number(req.query.status);
  const keyword = String(req.query.keyword || '').trim().slice(0, 50);
  const params = { keyword, status, pageSize, offset };
  const [rows, total] = await Promise.all([userModel.listForAdmin(params), userModel.countForAdmin(params)]);
  return ok(res, pageResult(total, rows.map(mapUser), page, pageSize));
}

async function setUserStatus(req, res) {
  const userId = parseId(req.params.id, '用户ID');
  const status = Number(req.body.status);
  assert([0, 1, 2].includes(status), '账号状态不合法');
  if (userId === req.user.user_id && status !== 0) throw badRequest('不能禁言或封禁自己');

  const user = await userModel.findById(userId);
  if (!user) throw notFound('用户不存在');
  if (user.is_admin === 1 && status !== 0) throw forbidden('不能禁言或封禁其他管理员');

  await userModel.setStatus(userId, status);
  const purgeContent = status === 2 && Boolean(req.body.purgeContent);
  if (purgeContent) {
    await db.query('UPDATE music_demo SET is_public = 0, is_blocked = 1 WHERE user_id = ?', [userId]);
    await db.query('UPDATE community_post SET is_deleted = 1 WHERE user_id = ?', [userId]);
    await db.query('UPDATE comment SET is_deleted = 1 WHERE user_id = ?', [userId]);
  }
  await adminLogModel.create({
    adminId: req.user.user_id,
    action: 'user_status',
    targetType: 'user',
    targetId: userId,
    detail: JSON.stringify({ status, nickname: user.nickname, purgeContent }),
    ip: req.ip,
  });

  const labels = { 0: '已解封', 1: '已禁言', 2: '已封禁' };
  return ok(res, { status, purgeContent }, purgeContent ? '已封禁并下架全部内容' : labels[status]);
}

async function resetUserPassword(req, res) {
  const userId = parseId(req.params.id, '用户ID');
  const password = validatePassword(req.body.password);
  const user = await userModel.findById(userId);
  if (!user) throw notFound('用户不存在');
  await userModel.adminResetPassword(userId, await hashPassword(password));
  await adminLogModel.create({
    adminId: req.user.user_id,
    action: 'user_reset_password',
    targetType: 'user',
    targetId: userId,
    detail: JSON.stringify({ nickname: user.nickname }),
    ip: req.ip,
  });
  return ok(res, null, '密码已重置');
}

/* ------------------------------ 作品 ------------------------------ */
async function listDemos(req, res) {
  const { page, pageSize, offset } = parsePage(req.query, 20, 100);
  const status = String(req.query.status || '').trim();
  const keyword = String(req.query.keyword || '').trim().slice(0, 50);
  const params = { keyword, status, pageSize, offset };
  const [rows, total] = await Promise.all([demoModel.listForAdmin(params), demoModel.countForAdmin(params)]);
  return ok(res, pageResult(total, rows.map(mapDemo), page, pageSize));
}

async function setDemoFeatured(req, res) {
  const demoId = parseId(req.params.id, '作品ID');
  const rows = await demoModel.listByIds([demoId], req.user.user_id);
  if (!rows.length) throw notFound('作品不存在');
  const featured = parseBoolInt(req.body.featured, 0) === 1;
  await demoModel.adminSetFeatured(demoId, featured);
  await adminLogModel.create({
    adminId: req.user.user_id,
    action: featured ? 'demo_feature' : 'demo_unfeature',
    targetType: 'demo',
    targetId: demoId,
    detail: JSON.stringify({ title: rows[0].title, featured }),
    ip: req.ip,
  });
  return ok(res, { featured }, featured ? '已标记为精选' : '已取消精选');
}

async function setDemoPublic(req, res) {
  const demoId = parseId(req.params.id, '作品ID');
  const isPublic = parseBoolInt(req.body.isPublic, 1);
  const rows = await demoModel.listByIds([demoId], req.user.user_id);
  if (!rows.length) throw notFound('作品不存在');
  await demoModel.adminSetPublic(demoId, isPublic);
  await adminLogModel.create({
    adminId: req.user.user_id,
    action: 'demo_visibility',
    targetType: 'demo',
    targetId: demoId,
    detail: JSON.stringify({ isPublic, title: rows[0].title }),
    ip: req.ip,
  });
  return ok(res, { isPublic: isPublic === 1 }, isPublic === 1 ? '作品已设为公开' : '作品已下架（转为私密）');
}

async function deleteDemo(req, res) {
  const demoId = parseId(req.params.id, '作品ID');
  const rows = await demoModel.listByIds([demoId], req.user.user_id);
  if (!rows.length) throw notFound('作品不存在');
  await demoModel.softDelete(demoId);
  await adminLogModel.create({
    adminId: req.user.user_id,
    action: 'demo_delete',
    targetType: 'demo',
    targetId: demoId,
    detail: JSON.stringify({ title: rows[0].title }),
    ip: req.ip,
  });
  return ok(res, { recycleDays: DEMO.RECYCLE_DAYS }, '违规作品已下架至回收站');
}

async function purgeDemo(req, res) {
  const demoId = parseId(req.params.id, '作品ID');
  const rows = await demoModel.listByIds([demoId], req.user.user_id);
  if (!rows.length) throw notFound('作品不存在');
  await demoModel.permanentDelete(demoId);
  removeUploadByUrl(rows[0].audio_url);
  removeUploadByUrl(rows[0].cover_url);
  removeUploadByUrl(rows[0].cover_thumb_url);
  await adminLogModel.create({
    adminId: req.user.user_id,
    action: 'demo_purge',
    targetType: 'demo',
    targetId: demoId,
    detail: JSON.stringify({ title: rows[0].title }),
    ip: req.ip,
  });
  return ok(res, null, '作品已永久删除');
}

/* ------------------------------ 举报（预留） ------------------------------ */
async function listReports(req, res) {
  const { page, pageSize, offset } = parsePage(req.query, 20, 100);
  const raw = req.query.status;
  const status = raw === undefined || raw === '' ? null : Number(raw);
  assert(status === null || [0, 1, 2].includes(status), '举报状态不正确');
  const [rows, total] = await Promise.all([
    reportModel.list({ pageSize, offset, status }),
    reportModel.count(status),
  ]);
  return ok(res, pageResult(total, rows, page, pageSize));
}

async function updateReportStatus(req, res) {
  const reportId = parseId(req.params.id);
  const status = Number(req.body.status);
  assert([0, 1, 2].includes(status), '举报状态不正确');

  const report = await reportModel.findById(reportId);
  if (!report) throw notFound('举报记录不存在');

  const remark = req.body.remark ? String(req.body.remark).trim().slice(0, 500) : null;
  const violationType = req.body.violationType ? String(req.body.violationType).trim().slice(0, 50) : null;
  const notifyReporter = req.body.notifyReporter === false || Number(req.body.notifyReporter) === 0 ? 0 : 1;

  await reportModel.updateStatus(reportId, status, req.user.user_id, { remark, violationType, notifyReporter });
  if (notifyReporter && Number(report.reporter_id) !== Number(req.user.user_id)) {
    const base =
      status === 1
        ? '你的举报已处理，感谢你帮助社区变得更好'
        : status === 2
          ? '经复核，该举报暂未认定违规'
          : '举报已改回待处理';
    await social.notify(report.reporter_id, {
      type: 'report',
      title: '举报处理结果',
      content: `${base}${remark ? ` 备注：${remark}` : ''}`,
      link: '/my/reports',
    });
  }
  await adminLogModel.create({
    adminId: req.user.user_id,
    action: 'report_handle',
    targetType: 'report',
    targetId: reportId,
    detail: JSON.stringify({ status, remark, violationType, notifyReporter }),
    ip: req.ip,
  });

  const text = status === 1 ? '已标记为处理完成' : status === 2 ? '已驳回该举报' : '已改回待处理';
  return ok(res, { reportId, status }, text);
}

/* ------------------------------ 全局紧急开关 ------------------------------ */
const SETTING_KEYS = ['register_enabled', 'publish_enabled', 'interaction_enabled', 'maintenance_mode', 'maintenance_notice'];

async function getSettings(req, res) {
  const settings = await settingService.getSettings(true);
  return ok(res, {
    registerEnabled: settings.register_enabled === '1',
    publishEnabled: settings.publish_enabled === '1',
    interactionEnabled: settings.interaction_enabled === '1',
    maintenanceMode: settings.maintenance_mode === '1',
    maintenanceNotice: settings.maintenance_notice,
  });
}

async function updateSetting(req, res) {
  const key = String(req.body.key || '');
  assert(SETTING_KEYS.includes(key), '开关不存在');

  // 维护公告是文本，其余为 0/1 开关
  if (key === 'maintenance_notice') {
    const notice = String(req.body.value || '').trim();
    assert(notice.length >= 1 && notice.length <= 200, '维护公告需为 1-200 字');
    await settingService.update(key, notice);
    await adminLogModel.create({
      adminId: req.user.user_id,
      action: 'setting_update',
      targetType: 'setting',
      targetId: null,
      detail: JSON.stringify({ key, value: notice }),
      ip: req.ip,
    });
    return ok(res, { key, value: notice }, '维护公告已更新');
  }

  const enabled = req.body.value === true || req.body.value === 1 || req.body.value === '1';
  await settingService.update(key, enabled ? '1' : '0');
  await adminLogModel.create({
    adminId: req.user.user_id,
    action: 'setting_update',
    targetType: 'setting',
    targetId: null,
    detail: JSON.stringify({ key, value: enabled ? '1' : '0' }),
    ip: req.ip,
  });
  return ok(res, { key, enabled }, enabled ? '已开启' : '已关闭');
}

/* ------------------------------ 操作日志 ------------------------------ */
async function listLogs(req, res) {
  const { page, pageSize, offset } = parsePage(req.query, 20, 100);
  const filters = {
    action: String(req.query.action || '').trim().slice(0, 50) || null,
    adminId: req.query.adminId ? parseId(req.query.adminId, '管理员ID') : null,
    from: String(req.query.from || '').trim() || null,
    to: String(req.query.to || '').trim() || null,
  };
  const [rows, total] = await Promise.all([
    adminLogModel.list({ pageSize, offset, ...filters }),
    adminLogModel.count(filters),
  ]);
  return ok(res, pageResult(total, rows, page, pageSize));
}

async function listSensitiveLogs(req, res) {
  const { page, pageSize, offset } = parsePage(req.query, 20, 100);
  const [rows, total] = await Promise.all([
    db.query(
      `SELECT s.*, u.nickname, u.username FROM sensitive_log s
       LEFT JOIN \`user\` u ON u.user_id = s.user_id
       ORDER BY s.log_id DESC LIMIT ? OFFSET ?`,
      [pageSize, offset]
    ),
    db.query('SELECT COUNT(*) AS total FROM sensitive_log'),
  ]);
  return ok(res, pageResult(Number(total[0].total), rows, page, pageSize));
}

/* ---------------------- v0.23 敏感词与看板 ---------------------- */
async function listSensitiveWords(req, res) {
  const category = req.query.category ? Number(req.query.category) : null;
  const keyword = String(req.query.keyword || '').trim();
  const where = [];
  const params = [];
  if (category) { where.push('category = ?'); params.push(category); }
  if (keyword) { where.push('word LIKE ?'); params.push(`%${keyword}%`); }
  const rows = await db.query(
    `SELECT word_id, word, category, created_at FROM sensitive_word ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY word_id DESC LIMIT 500`,
    params
  );
  return ok(res, { list: rows, total: rows.length });
}

async function createSensitiveWord(req, res) {
  const word = String(req.body.word || '').trim();
  const category = Number(req.body.category) || 2;
  assert(word.length >= 1 && word.length <= 50, '敏感词长度需为 1-50 个字符');
  assert([1, 2, 3].includes(category), '敏感词分类不正确');
  await db.execute('INSERT INTO sensitive_word (word, category) VALUES (?, ?) ON DUPLICATE KEY UPDATE category = VALUES(category)', [word, category]);
  sensitiveService.invalidateSensitiveCache();
  await adminLogModel.create({
    adminId: req.user.user_id, action: 'sensitive_word_create', targetType: 'sensitive_word',
    targetId: null, detail: JSON.stringify({ word, category }), ip: req.ip,
  });
  return ok(res, null, '敏感词已添加');
}

async function importSensitiveWords(req, res) {
  const raw = Array.isArray(req.body.words) ? req.body.words : String(req.body.words || '').split(/[\n,，;；]/);
  const category = Number(req.body.category) || 2;
  assert([1, 2, 3].includes(category), '敏感词分类不正确');
  const words = [...new Set(raw.map((item) => String(item).trim()).filter((item) => item.length >= 1 && item.length <= 50))].slice(0, 500);
  assert(words.length, '没有可导入的敏感词');
  for (const word of words) {
    await db.execute('INSERT INTO sensitive_word (word, category) VALUES (?, ?) ON DUPLICATE KEY UPDATE category = VALUES(category)', [word, category]);
  }
  sensitiveService.invalidateSensitiveCache();
  await adminLogModel.create({
    adminId: req.user.user_id, action: 'sensitive_word_import', targetType: 'sensitive_word',
    targetId: null, detail: JSON.stringify({ count: words.length, category }), ip: req.ip,
  });
  return ok(res, { count: words.length }, `已导入 ${words.length} 个敏感词`);
}

async function deleteSensitiveWord(req, res) {
  const id = parseId(req.params.id);
  await db.execute('DELETE FROM sensitive_word WHERE word_id = ?', [id]);
  sensitiveService.invalidateSensitiveCache();
  await adminLogModel.create({
    adminId: req.user.user_id, action: 'sensitive_word_delete', targetType: 'sensitive_word',
    targetId: id, detail: null, ip: req.ip,
  });
  return ok(res, null, '敏感词已删除');
}

function formatUptime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (days) return `${days} 天 ${hours} 小时`;
  if (hours) return `${hours} 小时 ${minutes} 分`;
  return `${minutes} 分钟`;
}

async function diskUsage(target) {
  try {
    const stats = await fsp.statfs(target);
    const total = Number(stats.bsize) * Number(stats.blocks);
    const free = Number(stats.bsize) * Number(stats.bavail);
    const used = Math.max(0, total - free);
    return {
      path: target,
      totalGb: Number((total / 1024 ** 3).toFixed(2)),
      freeGb: Number((free / 1024 ** 3).toFixed(2)),
      usedPercent: total ? Number(((used / total) * 100).toFixed(1)) : 0,
    };
  } catch {
    return null;
  }
}

async function readBackupStatus() {
  try {
    const file = path.join(env.serverRoot, 'backups', 'last-backup.json');
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    /* 状态文件损坏时按未知处理 */
  }
  return { status: 'unknown' };
}

async function systemOverview() {
  let dbStatus = 'ok';
  try {
    await db.query('SELECT 1');
  } catch {
    dbStatus = 'error';
  }
  const [uploads, backups] = await Promise.all([
    diskUsage(env.upload.root),
    diskUsage(path.join(env.serverRoot, 'backups')),
  ]);
  return {
    version: VERSION,
    node: process.version,
    uptimeSeconds: Math.floor(process.uptime()),
    uptimeText: formatUptime(process.uptime()),
    db: dbStatus,
    disk: { threshold: 80, uploads, backups },
    backup: await readBackupStatus(),
  };
}

function trendSeries(rows) {
  const map = new Map(rows.map((row) => {
    const date = row.day instanceof Date ? row.day : new Date(row.day);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    return [key, Number(row.total)];
  }));
  const result = [];
  const now = new Date();
  for (let i = 6; i >= 0; i -= 1) {
    const date = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    result.push({ date: key, count: map.get(key) || 0 });
  }
  return result;
}

async function dashboard(req, res) {
  const [pendingReports, todayReports, todayUsers, types, pendingAppeals, totals, trendUsers, trendDemos, reportTotals] = await Promise.all([
    db.query('SELECT COUNT(*) AS total FROM report WHERE status = 0'),
    db.query('SELECT COUNT(*) AS total FROM report WHERE DATE(created_at) = CURDATE()'),
    db.query('SELECT COUNT(*) AS total FROM `user` WHERE DATE(created_at) = CURDATE()'),
    db.query('SELECT reason, COUNT(*) AS total FROM report GROUP BY reason ORDER BY total DESC LIMIT 6'),
    db.query('SELECT COUNT(*) AS total FROM appeal WHERE status = 0'),
    db.query(`SELECT
      (SELECT COUNT(*) FROM \`user\`) AS total_users,
      (SELECT COUNT(*) FROM music_demo WHERE is_deleted = 0) AS total_demos,
      (SELECT COUNT(*) FROM music_demo WHERE is_deleted = 0 AND DATE(created_at) = CURDATE()) AS today_demos,
      (SELECT COUNT(*) FROM community WHERE status = 0) AS total_communities,
      (SELECT COUNT(*) FROM community_post WHERE is_deleted = 0 AND DATE(created_at) = CURDATE()) AS today_posts`),
    db.query(`SELECT DATE(created_at) AS day, COUNT(*) AS total FROM \`user\`
              WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
              GROUP BY DATE(created_at) ORDER BY day ASC`),
    db.query(`SELECT DATE(created_at) AS day, COUNT(*) AS total FROM music_demo
              WHERE is_deleted = 0 AND created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
              GROUP BY DATE(created_at) ORDER BY day ASC`),
    db.query(`SELECT COUNT(*) AS total, SUM(status <> 0) AS handled FROM report`),
  ]);
  const system = await systemOverview();
  const totalReportCount = Number(reportTotals[0]?.total || 0);
  const handledReportCount = Number(reportTotals[0]?.handled || 0);
  return ok(res, {
    pendingReports: Number(pendingReports[0].total),
    todayReports: Number(todayReports[0].total),
    todayUsers: Number(todayUsers[0].total),
    pendingAppeals: Number(pendingAppeals[0].total),
    violationTypes: types.map((row) => ({ reason: row.reason, total: Number(row.total) })),
    overview: {
      totalUsers: Number(totals[0].total_users),
      totalDemos: Number(totals[0].total_demos),
      todayDemos: Number(totals[0].today_demos),
      totalCommunities: Number(totals[0].total_communities),
      todayPosts: Number(totals[0].today_posts),
      reportRate: totalReportCount ? Math.round((handledReportCount / totalReportCount) * 1000) / 10 : 0,
    },
    trends: { users: trendSeries(trendUsers), demos: trendSeries(trendDemos) },
    backup: system.backup,
    system,
  });
}

async function systemStatus(req, res) {
  return ok(res, await systemOverview());
}

async function resetRateLimit(req, res) {
  const cleared = rateLimitStore.resetAll();
  const idempotent = idempotency.clear();
  await adminLogModel.create({
    adminId: req.user.user_id,
    action: 'system_reset_rate_limit',
    targetType: 'system',
    targetId: null,
    detail: JSON.stringify({ cleared, idempotent }),
    ip: req.ip,
  });
  return ok(res, { cleared, idempotent }, '限流计数已重置');
}

async function exportDailyReport(req, res) {
  const rows = await db.query(`SELECT
    (SELECT COUNT(*) FROM \`user\` WHERE DATE(created_at) = CURDATE()) AS users,
    (SELECT COUNT(*) FROM music_demo WHERE is_deleted = 0 AND DATE(created_at) = CURDATE()) AS demos,
    (SELECT COUNT(*) FROM community_post WHERE is_deleted = 0 AND DATE(created_at) = CURDATE()) AS posts,
    (SELECT COUNT(*) FROM report WHERE DATE(created_at) = CURDATE()) AS reports,
    (SELECT COUNT(*) FROM report WHERE status = 0) AS pending_reports,
    (SELECT COUNT(*) FROM music_demo WHERE is_deleted = 0 AND is_featured = 1) AS featured`);
  const row = rows[0];
  const csv = [
    '指标,数值',
    `今日新增用户,${Number(row.users)}`,
    `今日新增作品,${Number(row.demos)}`,
    `今日新增帖子,${Number(row.posts)}`,
    `今日新增举报,${Number(row.reports)}`,
    `待处理举报,${Number(row.pending_reports)}`,
    `精选作品,${Number(row.featured)}`,
    `导出时间,${new Date().toISOString()}`,
  ].join('\n');
  await adminLogModel.create({
    adminId: req.user.user_id,
    action: 'system_export_report',
    targetType: 'system',
    targetId: null,
    detail: null,
    ip: req.ip,
  });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="yuanyin-daily-${new Date().toISOString().slice(0, 10)}.csv"`);
  return res.send(`\uFEFF${csv}`);
}

async function cleanupExpired(req, res) {
  logger.cleanupOldLogs(30);
  const stats = await cleanupService.cleanupExpired();
  await adminLogModel.create({
    adminId: req.user.user_id,
    action: 'system_cleanup_expired',
    targetType: 'system',
    targetId: null,
    detail: JSON.stringify(stats),
    ip: req.ip,
  });
  return ok(res, stats, '已清理过期数据并归档超时接力');
}

async function cleanupLogs(req, res) {
  logger.cleanupOldLogs(90);
  await adminLogModel.create({
    adminId: req.user.user_id,
    action: 'system_cleanup_logs',
    targetType: 'system',
    targetId: null,
    detail: JSON.stringify({ days: 90 }),
    ip: req.ip,
  });
  return ok(res, null, '已触发 90 天前日志清理');
}

/* ------------------------------ 批量管理 ------------------------------ */
function parseIds(input, label = '选中项') {
  assert(Array.isArray(input) && input.length > 0 && input.length <= 100, `${label}需为 1-100 条`);
  return input.map((id) => parseId(id, label));
}

async function batchDemos(req, res) {
  const ids = parseIds(req.body.ids, '作品ID');
  const action = String(req.body.action || '');
  assert(['block', 'public', 'delete', 'restore'].includes(action), '批量操作不正确');
  if (action === 'block') {
    await db.query(`UPDATE music_demo SET is_public = 0, is_blocked = 1 WHERE demo_id IN (${ids.map(() => '?').join(',')})`, ids);
  } else if (action === 'public') {
    await db.query(`UPDATE music_demo SET is_public = 1, is_blocked = 0 WHERE demo_id IN (${ids.map(() => '?').join(',')})`, ids);
  } else if (action === 'restore') {
    await db.query(`UPDATE music_demo SET is_deleted = 0, is_blocked = 0 WHERE demo_id IN (${ids.map(() => '?').join(',')})`, ids);
  } else {
    await db.query(`UPDATE music_demo SET is_deleted = 1 WHERE demo_id IN (${ids.map(() => '?').join(',')})`, ids);
  }
  await adminLogModel.create({
    adminId: req.user.user_id,
    action: `demo_batch_${action}`,
    targetType: 'demo',
    targetId: null,
    detail: JSON.stringify({ ids }),
    ip: req.ip,
  });
  return ok(res, { count: ids.length }, `已批量处理 ${ids.length} 首作品`);
}

async function batchUsers(req, res) {
  const ids = parseIds(req.body.ids, '用户ID');
  const action = String(req.body.action || '');
  assert(['warn', 'mute', 'ban', 'unban'].includes(action), '批量操作不正确');
  const adminId = Number(req.user.user_id);
  const valid = ids.filter((id) => id !== adminId);
  if (!valid.length) throw badRequest('不能对自己执行该操作');
  if (action === 'warn') {
    for (const id of valid) {
      await social.notify(id, { type: 'penalty', title: '社区提醒', content: '你的近期操作收到一次提醒，请遵守社区规则', link: '/settings' });
    }
  } else {
    const status = action === 'mute' ? 1 : action === 'ban' ? 2 : 0;
    if (action === 'unban') {
      await db.query(`UPDATE \`user\` SET status = 0, mute_until = NULL WHERE user_id IN (${valid.map(() => '?').join(',')})`, valid);
    } else {
      await db.query(`UPDATE \`user\` SET status = ? WHERE user_id IN (${valid.map(() => '?').join(',')})`, [status, ...valid]);
    }
  }
  await adminLogModel.create({
    adminId,
    action: `user_batch_${action}`,
    targetType: 'user',
    targetId: null,
    detail: JSON.stringify({ ids: valid }),
    ip: req.ip,
  });
  return ok(res, { count: valid.length }, `已批量处理 ${valid.length} 位用户`);
}

async function listComments(req, res) {
  const { page, pageSize, offset } = parsePage(req.query, 20, 100);
  const keyword = String(req.query.keyword || '').trim();
  const where = keyword ? 'WHERE c.is_deleted = 0 AND c.content LIKE ?' : 'WHERE c.is_deleted = 0';
  const params = keyword ? [`%${keyword}%`] : [];
  const [rows, total] = await Promise.all([
    db.query(
      `SELECT c.comment_id, c.target_type, c.target_id, c.content, c.created_at, c.is_deleted,
         u.nickname, u.username
       FROM comment c LEFT JOIN \`user\` u ON u.user_id = c.user_id
       ${where} ORDER BY c.comment_id DESC LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    ),
    db.query(`SELECT COUNT(*) AS total FROM comment c ${where}`, params),
  ]);
  return ok(res, pageResult(Number(total[0].total), rows, page, pageSize));
}

async function listPosts(req, res) {
  const { page, pageSize, offset } = parsePage(req.query, 20, 100);
  const keyword = String(req.query.keyword || '').trim();
  const where = keyword ? 'WHERE p.is_deleted = 0 AND p.content LIKE ?' : 'WHERE p.is_deleted = 0';
  const params = keyword ? [`%${keyword}%`] : [];
  const [rows, total] = await Promise.all([
    db.query(
      `SELECT p.post_id, p.community_id, p.content, p.created_at, p.is_deleted,
         u.nickname, u.username, c.name AS community_name
       FROM community_post p LEFT JOIN \`user\` u ON u.user_id = p.user_id
       LEFT JOIN community c ON c.community_id = p.community_id
       ${where} ORDER BY p.post_id DESC LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    ),
    db.query(`SELECT COUNT(*) AS total FROM community_post p ${where}`, params),
  ]);
  return ok(res, pageResult(Number(total[0].total), rows, page, pageSize));
}

async function batchContents(req, res) {
  const type = String(req.body.type || '');
  assert(['comment', 'post'].includes(type), '内容类型不正确');
  const action = String(req.body.action || 'delete');
  assert(['delete', 'restore'].includes(action), '批量操作不正确');
  const ids = parseIds(req.body.ids, '内容ID');
  const table = type === 'comment' ? 'comment' : 'community_post';
  const key = type === 'comment' ? 'comment_id' : 'post_id';
  await db.query(
    `UPDATE ${table} SET is_deleted = ? WHERE ${key} IN (${ids.map(() => '?').join(',')})`,
    [action === 'restore' ? 0 : 1, ...ids]
  );
  await adminLogModel.create({
    adminId: req.user.user_id,
    action: `${type}_batch_${action}`,
    targetType: type,
    targetId: null,
    detail: JSON.stringify({ ids }),
    ip: req.ip,
  });
  return ok(res, { count: ids.length }, `已批量${action === 'restore' ? '恢复' : '删除'} ${ids.length} 条内容`);
}

async function batchReports(req, res) {
  const ids = parseIds(req.body.ids, '举报ID');
  const action = String(req.body.action || '');
  assert(['dismiss', 'pending'].includes(action), '批量操作不正确');
  const status = action === 'dismiss' ? 2 : 0;
  await db.query(
    `UPDATE report SET status = ?, handler_id = ?, handle_time = NOW(), notify_reporter = 0 WHERE report_id IN (${ids
      .map(() => '?')
      .join(',')})`,
    [status, req.user.user_id, ...ids]
  );
  await adminLogModel.create({
    adminId: req.user.user_id,
    action: `report_batch_${action}`,
    targetType: 'report',
    targetId: null,
    detail: JSON.stringify({ ids, status }),
    ip: req.ip,
  });
  return ok(res, { count: ids.length }, `已批量${action === 'dismiss' ? '取消' : '改回待处理'} ${ids.length} 条举报`);
}


/* ---------------------- v0.27 功能开关与 AI 配置 ---------------------- */
const FEATURE_META = {
  VERSION_HISTORY: '版本记录',
  GUESTBOOK: '公开留言板',
  COLLECT_NOTE: '合集备注',
  TOOLBOX: '本地创作工具箱',
  CHALLENGE: '主题挑战',
  TAG_AGGREGATE: '标签聚合',
  JOURNAL: '创作手记',
  CREATOR_QUIZ: '创作者自定义答题',
  CHALLENGE_QUIZ: '主题挑战答题',
  RELAY: '共创接力',
  AI_ASSISTANT: '大模型进阶助手',
  GUESS_NAME: '猜歌名',
  GUESS_CATEGORY: '猜分类',
};

async function getFeatureFlags(req, res) {
  const values = features.all();
  return ok(res, {
    list: Object.entries(FEATURE_META).map(([name, label]) => ({ name, label, enabled: Boolean(values[name]) })),
  });
}

async function updateFeatureFlag(req, res) {
  const name = String(req.body.name || '');
  if (!FEATURE_META[name]) throw badRequest('开关不存在');
  const enabled = req.body.enabled === true || req.body.enabled === 1 || req.body.enabled === '1';
  await features.setRuntime(name, enabled);
  await adminLogModel.create({
    adminId: req.user.user_id, action: 'feature_update', targetType: 'feature', targetId: null,
    detail: JSON.stringify({ name, enabled }), ip: req.ip,
  });
  return ok(res, { name, enabled }, `${FEATURE_META[name]}已${enabled ? '开启' : '关闭'}`);
}

async function getAiConfig(req, res) {
  return ok(res, await aiService.adminConfig());
}

async function updateAiConfig(req, res) {
  const data = await aiService.updateConfig(req.body || {});
  await adminLogModel.create({
    adminId: req.user.user_id, action: 'ai_config_update', targetType: 'ai', targetId: null,
    detail: JSON.stringify({ provider: data.provider, model: data.model, dailyLimit: data.dailyLimit, enabled: data.enabled, hasKey: data.hasKey }),
    ip: req.ip,
  });
  return ok(res, data, '大模型配置已更新');
}

async function getAiStats(req, res) {
  return ok(res, { list: await aiService.stats(Number(req.query.days) || 7) });
}

module.exports = {
  dashboard,
  systemStatus,
  resetRateLimit,
  cleanupLogs,
  cleanupExpired,
  exportDailyReport,
  listSensitiveWords,
  createSensitiveWord,
  importSensitiveWords,
  deleteSensitiveWord,
  listUsers,
  setUserStatus,
  resetUserPassword,
  listDemos,
  setDemoPublic,
  setDemoFeatured,
  deleteDemo,
  purgeDemo,
  listReports,
  updateReportStatus,
  getSettings,
  updateSetting,
  listLogs,
  listSensitiveLogs,
  batchDemos,
  batchUsers,
  listComments,
  listPosts,
  batchContents,
  batchReports,
  getFeatureFlags,
  updateFeatureFlag,
  getAiConfig,
  updateAiConfig,
  getAiStats,
};
