/** v0.25 系统级日计数，不含用户维度；失败不影响业务。 */
const db = require('../config/db');
const logger = require('../utils/logger');

async function record(key) {
  try {
    await db.execute(
      `INSERT INTO feature_metrics_daily (metric_date, metric_key, count)
       VALUES (CURDATE(), ?, 1) ON DUPLICATE KEY UPDATE count = count + 1`,
      [String(key).slice(0, 50)]
    );
  } catch (err) {
    logger.warn('功能计数写入失败', err.message);
  }
}

async function recent(days = 7) {
  return db.query(
    `SELECT metric_date, metric_key, count FROM feature_metrics_daily
     WHERE metric_date >= DATE_SUB(CURDATE(), INTERVAL ${Number(days)} DAY)
     ORDER BY metric_date DESC, metric_key ASC`
  );
}

module.exports = { record, recent };
