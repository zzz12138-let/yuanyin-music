/**
 * 上传配额统计：单用户单日音频 20 首 / 图片 50 张。
 */
const db = require('../config/db');

async function countToday(userId, fileType) {
  const rows = await db.query(
    'SELECT COUNT(*) AS total FROM upload_log WHERE user_id = ? AND file_type = ? AND created_at >= CURDATE()',
    [userId, fileType]
  );
  return Number(rows[0].total);
}

async function record(userId, fileType, fileSize) {
  await db.execute('INSERT INTO upload_log (user_id, file_type, file_size) VALUES (?, ?, ?)', [
    userId,
    fileType,
    fileSize || 0,
  ]);
}

module.exports = { countToday, record };
