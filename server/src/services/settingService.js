/**
 * 全局开关与公告读取（5 秒内存缓存，后台切换后几秒内生效）。
 */
const settingModel = require('../models/settingModel');
const logger = require('../utils/logger');

const CACHE_TTL = 5000;
const DEFAULT_NOTICE = '站点正在做一次小小的维护升级，很快回来。';

let cache = null;
let expireAt = 0;

function normalize(data) {
  return {
    register_enabled: data.register_enabled ?? '1',
    publish_enabled: data.publish_enabled ?? '1',
    interaction_enabled: data.interaction_enabled ?? '1',
    maintenance_mode: data.maintenance_mode ?? '0',
    maintenance_notice: data.maintenance_notice || DEFAULT_NOTICE,
  };
}

async function getSettings(force = false) {
  if (!force && cache && Date.now() < expireAt) return cache;
  try {
    cache = normalize(await settingModel.getAll());
    expireAt = Date.now() + CACHE_TTL;
    return cache;
  } catch (err) {
    logger.warn('读取系统开关失败，按默认值处理', err.message);
    return normalize({});
  }
}

async function isEnabled(key) {
  const settings = await getSettings();
  return settings[key] !== '0';
}

async function update(key, value) {
  await settingModel.set(key, String(value));
  cache = null;
  expireAt = 0;
}

module.exports = { getSettings, isEnabled, update, DEFAULT_NOTICE };
