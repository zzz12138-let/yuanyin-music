/**
 * 定期清理：删除超过冷静期的作品 / 歌单，并把注销冷静期到期的账号正式标记为已注销。
 * 每日 02:00 执行；作品/歌单与账号注销可分别手动触发。
 */
const demoModel = require('../models/demoModel');
const playlistModel = require('../models/playlistModel');
const userModel = require('../models/userModel');
const messageModel = require('../models/messageModel');
const notificationModel = require('../models/notificationModel');
const communityModel = require('../models/communityModel');
const collectionModel = require('../models/collectionModel');
const quizModel = require('../models/quizModel');
const versionModel = require('../models/versionModel');
const noteModel = require('../models/noteModel');
const creatorQuizModel = require('../models/creatorQuizModel');
const challengeQuizModel = require('../models/challengeQuizModel');
const relayModel = require('../models/relayModel');
const db = require('../config/db');
const { DEMO, PLAYLIST, USER } = require('../utils/constants');
const { removeUploadByUrl } = require('../utils/fileCleanup');
const logger = require('../utils/logger');
const env = require('../config/env');
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');
const fsp = require('fs/promises');

const jobStatus = {
  cleanup: { status: 'idle', lastRunAt: null },
  backup: { status: 'idle', lastRunAt: null },
};

function getJobStatus() {
  return { ...jobStatus };
}

/** 永久删除超过 30 天冷静期的作品与歌单 */
async function cleanupDemosAndPlaylists() {
  const stats = { demos: 0, playlists: 0, collections: 0 };

  const demos = await demoModel.findExpiredDeleted(DEMO.RECYCLE_DAYS);
  for (const demo of demos) {
    await demoModel.permanentDelete(demo.demo_id);
    removeUploadByUrl(demo.audio_url);
    removeUploadByUrl(demo.cover_url);
    stats.demos += 1;
  }

  const playlists = await playlistModel.findExpiredDeleted(PLAYLIST.RECYCLE_DAYS);
  for (const playlist of playlists) {
    await playlistModel.permanentDelete(playlist.playlist_id);
    stats.playlists += 1;
  }

  stats.collections = await collectionModel.purgeExpired(30);

  return stats;
}

/** 注销冷静期满 30 天的账号标记为已注销 */
async function expireAccounts() {
  return userModel.finalizeExpiredDeactivations(USER.DELETE_COOLDOWN_DAYS);
}

async function cleanupTempFiles(maxAgeMs = 24 * 60 * 60 * 1000) {
  let removed = 0;
  try {
    const names = await fsp.readdir(env.upload.tmpDir);
    const now = Date.now();
    for (const name of names) {
      const filePath = path.join(env.upload.tmpDir, name);
      const stat = await fsp.stat(filePath).catch(() => null);
      if (stat && stat.isFile() && now - stat.mtimeMs > maxAgeMs) {
        await fsp.unlink(filePath).catch(() => {});
        removed += 1;
      }
    }
  } catch {
    /* .tmp 不存在时忽略 */
  }
  return removed;
}

/** v0.22：闲置招募 30 天结束、90 天无新帖社群标记低活跃（不删数据） */
async function archiveIdleContent() {
  const recruits = await db.query(
    "UPDATE recruit_post SET status = 3, archived_at = NOW() WHERE status = 1 AND is_deleted = 0 AND last_active_at < DATE_SUB(NOW(), INTERVAL 30 DAY)"
  );
  const communities = await db.query(
    "UPDATE community SET inactive = 1 WHERE is_public = 1 AND status = 0 AND dissolve_status = 0 AND COALESCE(last_post_at, created_at) < DATE_SUB(NOW(), INTERVAL 90 DAY)"
  );
  await db.query("UPDATE challenges SET status = 3 WHERE status = 2 AND end_at < DATE_SUB(NOW(), INTERVAL 30 DAY)");
  const relays = await relayModel.archiveExpired();
  return { recruits: Number(recruits.affectedRows || 0), communities: Number(communities.affectedRows || 0), relays };
}

async function cleanupExpired() {
  const demoStats = await cleanupDemosAndPlaylists();
  const notes = await noteModel.cleanup(30);
  const versions = await versionModel.cleanupDeleted(30);
  const quiz = await quizModel.cleanupOld(30);
  const creatorQuiz = await creatorQuizModel.cleanup(30);
  const challengeQuiz = await challengeQuizModel.cleanup(30);
  const aiLogs = await db.execute('DELETE FROM ai_call_log WHERE created_at < DATE_SUB(NOW(), INTERVAL 30 DAY)');
  const aiGenerations = await db.execute('DELETE FROM ai_generation WHERE created_at < DATE_SUB(NOW(), INTERVAL 30 DAY)');
  const users = await expireAccounts();
  const tmp = await cleanupTempFiles();
  const messages = await messageModel.cleanup(30);
  const notifications = await notificationModel.cleanup(30);
  const dissolves = await communityModel.finalizeDissolves();
  const archived = await archiveIdleContent();
  const metrics = await db.execute('DELETE FROM feature_metrics_daily WHERE metric_date < DATE_SUB(CURDATE(), INTERVAL 90 DAY)');
  return { ...demoStats, users, tmp, messages, notifications, dissolves, archived, notes, versions, quiz, creatorQuiz, challengeQuiz, aiLogs: Number(aiLogs.affectedRows || 0), aiGenerations: Number(aiGenerations.affectedRows || 0), metrics: Number(metrics.affectedRows || 0) };
}

/** 每日凌晨 2 点执行清理 */
function scheduleDaily() {
  const schedule = require('node-schedule');
  const job = schedule.scheduleJob('0 2 * * *', async () => {
    try {
      const stats = await cleanupExpired();
      jobStatus.cleanup = { status: 'success', lastRunAt: new Date().toISOString() };
      logger.info('[定时清理] 完成', JSON.stringify(stats));
    } catch (err) {
      jobStatus.cleanup = { status: 'failed', lastRunAt: new Date().toISOString() };
      logger.error('[定时清理] 执行失败', err);
    }
  });
  logger.info('[定时清理] 已注册每日 02:00 清理任务');

  // 每日 04:00 清理 90 天前日志（v0.22）
  schedule.scheduleJob('0 4 * * *', () => logger.cleanupOldLogs(90));
  return job;
}

/** 每日 03:30 自动备份数据库（保留 7 天，支持镜像目录） */
function scheduleBackup() {
  const schedule = require('node-schedule');
  const script = path.join(env.serverRoot, 'scripts', 'backup-db.sh');
  if (!fs.existsSync(script)) {
    logger.warn('[备份] 未找到 scripts/backup-db.sh，跳过自动备份');
    return null;
  }
  const job = schedule.scheduleJob('30 3 * * *', () => {
    execFile('bash', [script], { cwd: env.serverRoot }, (err, stdout, stderr) => {
      if (err) {
        jobStatus.backup = { status: 'failed', lastRunAt: new Date().toISOString() };
        logger.error('[备份] 执行失败', err);
      } else {
        jobStatus.backup = { status: 'success', lastRunAt: new Date().toISOString() };
        logger.info('[备份] 完成', String(stdout).trim() || String(stderr).trim());
      }
    });
  });
  logger.info('[备份] 已注册每日 03:30 数据库备份任务');
  return job;
}

module.exports = { cleanupDemosAndPlaylists, expireAccounts, cleanupTempFiles, cleanupExpired, archiveIdleContent, scheduleDaily, scheduleBackup, getJobStatus };
