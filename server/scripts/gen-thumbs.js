/**
 * 为历史封面批量生成 200x200 缩略图，并回写 cover_thumb_url。
 * 用法：node scripts/gen-thumbs.js
 */
const path = require('path');
const fs = require('fs');
const sharp = require('sharp');
const db = require('../src/config/db');
const env = require('../src/config/env');
const { THUMB } = require('../src/utils/constants');

(async () => {
  const rows = await db.query(
    "SELECT demo_id, cover_url FROM music_demo WHERE cover_url LIKE '/uploads/cover/%'"
  );
  let created = 0;
  for (const row of rows) {
    const rel = row.cover_url.replace(/^\/uploads\//, '');
    const src = path.join(env.upload.root, rel);
    if (!fs.existsSync(src)) continue;
    const dir = path.dirname(src);
    const base = path.basename(src, path.extname(src));
    const thumbName = `${base}_thumb.jpg`;
    const dest = path.join(dir, thumbName);
    if (!fs.existsSync(dest)) {
      await sharp(src).resize(THUMB.SIZE, THUMB.SIZE, { fit: 'cover' }).jpeg({ quality: THUMB.QUALITY }).toFile(dest);
      created += 1;
    }
    await db.execute('UPDATE music_demo SET cover_thumb_url = ? WHERE demo_id = ?', [
      `/uploads/cover/${thumbName}`,
      row.demo_id,
    ]);
  }
  console.log(`缩略图处理完成：${rows.length} 首作品，新建 ${created} 张缩略图`);
  await db.pool.end();
})().catch(async (err) => {
  console.error(err);
  await db.pool.end().catch(() => {});
  process.exit(1);
});
