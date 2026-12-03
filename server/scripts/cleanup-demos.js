#!/usr/bin/env node
/** 手动执行：永久删除超过 30 天冷静期的作品与歌单。 */
const { cleanupDemosAndPlaylists } = require('../src/services/cleanupService');

cleanupDemosAndPlaylists()
  .then((stats) => {
    console.log('[cleanup-demos] 完成', stats);
    process.exit(0);
  })
  .catch((err) => {
    console.error('[cleanup-demos] 失败', err);
    process.exit(1);
  });
