/**
 * 服务启动入口。
 */
const fs = require('fs');
const env = require('./config/env');
const app = require('./app');
const db = require('./config/db');
const logger = require('./utils/logger');
const cleanupService = require('./services/cleanupService');
const features = require('./utils/features');
const { VERSION } = require('./utils/constants');

function ensureDirs() {
  [env.upload.root, env.upload.tmpDir, env.upload.audioDir, env.upload.coverDir, env.upload.avatarDir].forEach((dir) =>
    fs.mkdirSync(dir, { recursive: true })
  );
}

async function bootstrap() {
  ensureDirs();

  try {
    await db.testConnection();
    logger.info(`数据库连接成功：${env.db.host}:${env.db.port}/${env.db.database}`);
  } catch (err) {
    logger.error('数据库连接失败，请检查 server/.env 中的数据库配置', err);
    process.exit(1);
  }

  await features.init();

  cleanupService.scheduleDaily();
  cleanupService.scheduleBackup();
  logger.cleanupOldLogs(30);

  const server = app.listen(env.port, () => {
    logger.info(`源起音乐 v${VERSION} 服务已启动：http://localhost:${env.port}`);
    logger.info(`静态资源目录：${env.upload.root}`);
  });

  const shutdown = (signal) => {
    logger.info(`收到 ${signal}，正在关闭服务...`);
    server.close(async () => {
      await db.pool.end().catch(() => {});
      process.exit(0);
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  process.on('unhandledRejection', (reason) => {
    logger.error('未处理的 Promise 拒绝', reason);
  });
  process.on('uncaughtException', (err) => {
    logger.error('未捕获的异常', err);
  });
}

bootstrap();
