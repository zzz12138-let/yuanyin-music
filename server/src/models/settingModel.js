/**
 * 系统全局开关数据访问层。
 */
const db = require('../config/db');

async function getAll() {
  const rows = await db.query('SELECT setting_key, setting_value FROM system_setting');
  return Object.fromEntries(rows.map((row) => [row.setting_key, row.setting_value]));
}

async function set(key, value) {
  await db.execute(
    'INSERT INTO system_setting (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)',
    [key, value]
  );
}

module.exports = { getAll, set };
