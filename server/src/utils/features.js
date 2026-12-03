/** v0.25/v0.27 功能开关：环境变量 + 数据库运行时覆盖；后台切换后立即生效。 */
const { FEATURE_FLAGS } = require('./constants');
const db = require('../config/db');

const ENV_KEYS = {
  VERSION_HISTORY: 'FEATURE_VERSION_HISTORY',
  GUESTBOOK: 'FEATURE_GUESTBOOK',
  COLLECT_NOTE: 'FEATURE_COLLECT_NOTE',
  TOOLBOX: 'FEATURE_TOOLBOX',
  CHALLENGE: 'FEATURE_CHALLENGE',
  TAG_AGGREGATE: 'FEATURE_TAG_AGGREGATE',
  JOURNAL: 'FEATURE_JOURNAL',
  CREATOR_QUIZ: 'FEATURE_CREATOR_QUIZ',
  CHALLENGE_QUIZ: 'FEATURE_CHALLENGE_QUIZ',
  RELAY: 'FEATURE_RELAY',
  AI_ASSISTANT: 'FEATURE_AI_ASSISTANT',
  GUESS_NAME: 'FEATURE_GUESS_NAME',
  GUESS_CATEGORY: 'FEATURE_GUESS_CATEGORY',
};

const overrides = new Map();
const SETTING_PREFIX = 'feature_';

function parseEnabled(value) {
  if (value === undefined || value === null) return null;
  return !['0', 'false', 'off', 'no'].includes(String(value).toLowerCase());
}

function isEnabled(name) {
  if (overrides.has(name)) return overrides.get(name);
  const envKey = ENV_KEYS[name] || `FEATURE_${name}`;
  const envValue = parseEnabled(process.env[envKey]);
  if (envValue !== null) return envValue;
  return FEATURE_FLAGS[name] !== false;
}

function all() {
  return Object.keys(FEATURE_FLAGS).reduce((acc, key) => { acc[key] = isEnabled(key); return acc; }, {});
}

/** 启动时加载数据库覆盖值；失败时保留环境变量/默认值。 */
async function init() {
  try {
    const rows = await db.query(
      `SELECT setting_key, setting_value FROM system_setting WHERE setting_key LIKE 'feature\\_%'`
    );
    overrides.clear();
    for (const row of rows) {
      const name = String(row.setting_key).slice(SETTING_PREFIX.length);
      if (FEATURE_FLAGS[name] === undefined) continue;
      const value = parseEnabled(row.setting_value);
      if (value !== null) overrides.set(name, value);
    }
  } catch {
    /* 数据库尚未迁移时不影响启动 */
  }
}

async function setRuntime(name, enabled) {
  if (FEATURE_FLAGS[name] === undefined) return false;
  await db.execute(
    `INSERT INTO system_setting (setting_key, setting_value, description)
     VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
    [`${SETTING_PREFIX}${name}`, enabled ? '1' : '0', `功能开关：${name}`]
  );
  overrides.set(name, Boolean(enabled));
  return true;
}

function requireFeature(name) {
  return (_req, res, next) => {
    if (isEnabled(name)) return next();
    return res.status(503).json({ code: 503, message: '该功能暂时维护中，请稍后再试', data: null });
  };
}

module.exports = { isEnabled, all, init, setRuntime, requireFeature, ENV_KEYS };
