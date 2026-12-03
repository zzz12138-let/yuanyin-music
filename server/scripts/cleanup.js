/**
 * 手动清理脚本：node scripts/cleanup.js
 * 立即清理超过 30 天冷静期的作品、歌单，并处理到期的账号注销。
 */
const db = require('../src/config/db');
const cleanupService = require('../src/services/cleanupService');
const logger = require('../src/utils/logger');

(async () => {
  try {
    const stats = await cleanupService.cleanupExpired();
    logger.info('手动清理完成', JSON.stringify(stats));
  } catch (err) {
    logger.error('手动清理失败', err);
    process.exitCode = 1;
  } finally {
    await db.pool.end().catch(() => {});
  }
})();
