#!/usr/bin/env node
/** 手动执行：把注销冷静期满 30 天的账号标记为已注销。 */
const { expireAccounts } = require('../src/services/cleanupService');

expireAccounts()
  .then((count) => {
    console.log(`[expire-accounts] 完成，处理 ${count} 个账号`);
    process.exit(0);
  })
  .catch((err) => {
    console.error('[expire-accounts] 失败', err);
    process.exit(1);
  });
