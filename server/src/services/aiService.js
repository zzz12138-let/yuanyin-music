/**
 * v0.27 大模型进阶助手。
 * 仅做创作辅助；不生成完整作品，不做版权担保。OpenAI 兼容接口，可配置、可关闭、可降级。
 */
const db = require('../config/db');
const settingModel = require('../models/settingModel');
const sensitiveService = require('../services/sensitiveService');
const features = require('../utils/features');
const { AI_DAILY_LIMIT_DEFAULT, AI_TIMEOUT_MS, AI_CAPABILITIES } = require('../utils/constants');
const { AppError, badRequest, serviceUnavailable } = require('../utils/http');
const logger = require('../utils/logger');
const social = require('../services/socialService');

const DISCLAIMER = '结果由大模型生成，仅供参考；不构成版权担保，请自行判断并承担使用风险。';
const CAPABILITY_LABELS = {
  lyrics_polish: '歌词润色优化',
  inspiration: '创作灵感发散',
  copywriting: '文案智能优化',
  chords: '和弦走向建议',
};

function normalizeConfig(data) {
  return {
    enabled: data.ai_enabled === '1' || data.ai_enabled === 'true' || data.ai_enabled === true,
    provider: String(data.ai_provider || 'openai-compatible').slice(0, 32),
    baseUrl: String(data.ai_base_url || 'https://api.openai.com/v1').replace(/\/+$/, ''),
    apiKey: String(data.ai_api_key || ''),
    model: String(data.ai_model || 'gpt-4o-mini').slice(0, 64),
    dailyLimit: Math.max(1, Math.min(100, Number(data.ai_daily_limit) || AI_DAILY_LIMIT_DEFAULT)),
  };
}

async function getConfig() {
  return normalizeConfig(await settingModel.getAll());
}

async function status() {
  const config = await getConfig();
  return {
    enabled: features.isEnabled('AI_ASSISTANT') && config.enabled && Boolean(config.apiKey),
    featureEnabled: features.isEnabled('AI_ASSISTANT'),
    configured: Boolean(config.apiKey),
    provider: config.provider,
    model: config.model,
    dailyLimit: config.dailyLimit,
  };
}

async function usedToday(userId) {
  const rows = await db.query(
    'SELECT COUNT(*) AS total FROM ai_call_log WHERE user_id = ? AND created_at >= CURDATE() AND created_at < DATE_ADD(CURDATE(), INTERVAL 1 DAY)',
    [userId]
  );
  return Number(rows[0].total);
}

async function quota(userId) {
  const config = await getConfig();
  const used = await usedToday(userId);
  return { used, limit: config.dailyLimit, remaining: Math.max(0, config.dailyLimit - used) };
}

function buildMessages(capability, input) {
  const common = '你是源起音乐社区的创作辅助助手。只提供创作参考，不生成完整作品，不承诺版权或商业效果。请用中文回答，结构清晰，不要输出技术说明。';
  if (capability === 'lyrics_polish') {
    return [
      { role: 'system', content: `${common} 输出 3 个不同方向的润色版本，每个版本标注方向，保留原意。` },
      { role: 'user', content: `原始歌词：\n${input.lyrics}\n\n风格：${input.style || '不限'}` },
    ];
  }
  if (capability === 'inspiration') {
    return [
      { role: 'system', content: `${common} 输出 5 个不同的创作方向，每个方向包含一句旋律/编曲思路。` },
      { role: 'user', content: `主题关键词：${input.keywords}\n情绪：${input.mood || '不限'}` },
    ];
  }
  if (capability === 'copywriting') {
    return [
      { role: 'system', content: `${common} 输出 3 版文案，分别偏简洁、叙事、诗意，不夸大事实。` },
      { role: 'user', content: `标题：${input.title || '未命名'}\n简介/草稿：${input.text}\n场景：${input.scene || '作品发布'}` },
    ];
  }
  if (capability === 'chords') {
    return [
      { role: 'system', content: `${common} 输出 3 组常用和弦走向，标注级数与适合段落，提醒仅作参考。` },
      { role: 'user', content: `情绪：${input.mood || '温柔'}\n风格：${input.style || '流行'}\n调性：${input.key || 'C'}` },
    ];
  }
  throw badRequest('不支持的能力');
}

function validateInput(capability, input) {
  if (!AI_CAPABILITIES.includes(capability)) throw badRequest('不支持的能力');
  const payload = input && typeof input === 'object' ? input : {};
  const read = (key, label, { min = 1, max = 3000, required = false } = {}) => {
    const value = String(payload[key] || '').trim();
    if (required && value.length < min) throw badRequest(`请填写${label}`);
    if (value.length > max) throw badRequest(`${label}最多 ${max} 个字`);
    return value;
  };
  if (capability === 'lyrics_polish') return { lyrics: read('lyrics', '原始歌词', { max: 3000, required: true }), style: read('style', '风格', { max: 50 }) };
  if (capability === 'inspiration') return { keywords: read('keywords', '主题关键词', { max: 200, required: true }), mood: read('mood', '情绪', { max: 50 }) };
  if (capability === 'copywriting') return { title: read('title', '标题', { max: 100 }), text: read('text', '文案草稿', { max: 3000, required: true }), scene: read('scene', '场景', { max: 50 }) };
  return { mood: read('mood', '情绪', { max: 50 }), style: read('style', '风格', { max: 50 }), key: read('key', '调性', { max: 10 }) };
}

function friendlyError(err) {
  if (err instanceof AppError) return err;
  if (err?.name === 'AbortError') return serviceUnavailable('服务繁忙，请稍后再试');
  logger.warn('[ai] 调用失败', err?.message || err);
  return serviceUnavailable('服务繁忙，请稍后再试');
}

async function call(userId, capability, input, { ip = null } = {}) {
  if (!features.isEnabled('AI_ASSISTANT')) throw serviceUnavailable('进阶助手暂时关闭');
  const config = await getConfig();
  if (!config.enabled) throw serviceUnavailable('进阶助手暂时关闭');
  if (!config.apiKey) throw serviceUnavailable('进阶助手尚未配置，请联系管理员');

  const payload = validateInput(capability, input);
  const inputText = Object.values(payload).filter(Boolean).join('\n');
  await sensitiveService.assertSafe(inputText, { scene: 'ai_input', userId, ip });

  const used = await usedToday(userId);
  if (used >= config.dailyLimit) {
    const existing = await db.query(
      "SELECT notification_id FROM notification WHERE user_id = ? AND type = 'system' AND title = '进阶助手额度已用完' AND created_at >= CURDATE() LIMIT 1",
      [userId]
    ).catch(() => []);
    if (!existing.length) {
      await social.notify(userId, { type: 'system', title: '进阶助手额度已用完', content: `今天已使用 ${used} 次，明天 0 点刷新。本地工具箱不受影响。`, link: '/toolbox' }).catch(() => {});
    }
    throw new AppError(429, `今天的进阶助手额度用完了（每天 ${config.dailyLimit} 次），明天再来吧`);
  }

  const started = Date.now();
  let responseText = '';
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
    let response;
    try {
      response = await fetch(`${config.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
        body: JSON.stringify({
          model: config.model,
          messages: buildMessages(capability, payload),
          temperature: 0.8,
          max_tokens: 1600,
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    if (!response.ok) throw new Error(`upstream_${response.status}`);
    const data = await response.json();
    responseText = String(data?.choices?.[0]?.message?.content || '').trim();
    if (!responseText) throw new Error('empty_response');
    await sensitiveService.assertSafe(responseText, { scene: 'ai_output', userId, ip });
  } catch (err) {
    await db.execute(
      'INSERT INTO ai_call_log (user_id, capability, provider, model, status, error_code, latency_ms) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [userId, capability, config.provider, config.model, 'failed', (err?.message || 'failed').slice(0, 32), Date.now() - started]
    ).catch(() => {});
    throw friendlyError(err);
  }

  await db.execute(
    'INSERT INTO ai_call_log (user_id, capability, provider, model, status, latency_ms) VALUES (?, ?, ?, ?, ?, ?)',
    [userId, capability, config.provider, config.model, 'success', Date.now() - started]
  );
  const result = await db.execute(
    'INSERT INTO ai_generation (user_id, capability, content) VALUES (?, ?, ?)',
    [userId, capability, responseText]
  );
  return {
    generationId: result.insertId,
    capability,
    capabilityLabel: CAPABILITY_LABELS[capability],
    content: responseText,
    disclaimer: DISCLAIMER,
    quota: await quota(userId),
  };
}

async function adminConfig() {
  const config = await getConfig();
  return {
    ...config,
    apiKey: config.apiKey ? `****${config.apiKey.slice(-4)}` : '',
    hasKey: Boolean(config.apiKey),
    featureEnabled: features.isEnabled('AI_ASSISTANT'),
  };
}

async function updateConfig(body) {
  const current = await getConfig();
  const provider = String(body.provider || current.provider).trim().slice(0, 32);
  if (!['openai-compatible'].includes(provider)) throw badRequest('暂只支持 OpenAI 兼容服务商');
  const baseUrl = String(body.baseUrl || current.baseUrl).trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^\s]+$/i.test(baseUrl)) throw badRequest('接口地址需为 http(s) 地址');
  const model = String(body.model || current.model).trim().slice(0, 64);
  if (!model) throw badRequest('请填写模型名称');
  const dailyLimit = Number(body.dailyLimit ?? current.dailyLimit);
  if (!Number.isInteger(dailyLimit) || dailyLimit < 1 || dailyLimit > 100) throw badRequest('每日额度需为 1-100');
  const rawKey = body.apiKey === undefined ? '' : String(body.apiKey).trim();
  const keyInput = rawKey.startsWith('****') ? '' : rawKey;
  const apiKey = keyInput || current.apiKey;
  await settingModel.set('ai_provider', provider);
  await settingModel.set('ai_base_url', baseUrl);
  await settingModel.set('ai_model', model);
  await settingModel.set('ai_daily_limit', String(dailyLimit));
  if (keyInput) await settingModel.set('ai_api_key', apiKey);
  if (body.clearKey === true) await settingModel.set('ai_api_key', '');
  if (body.enabled !== undefined) await settingModel.set('ai_enabled', body.enabled ? '1' : '0');
  return adminConfig();
}

async function stats(days = 7) {
  const safeDays = Math.max(1, Math.min(90, Number(days) || 7));
  const rows = await db.query(
    `SELECT DATE(created_at) AS date, capability, COUNT(*) AS total,
       SUM(status = 'success') AS success, SUM(status = 'failed') AS failed
     FROM ai_call_log WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ${safeDays} DAY)
     GROUP BY DATE(created_at), capability ORDER BY date DESC, capability ASC`
  );
  return rows.map((row) => ({
    date: row.date instanceof Date ? row.date.toISOString().slice(0, 10) : String(row.date).slice(0, 10),
    capability: row.capability,
    label: CAPABILITY_LABELS[row.capability] || row.capability,
    total: Number(row.total),
    success: Number(row.success),
    failed: Number(row.failed),
  }));
}

module.exports = { getConfig, status, quota, call, adminConfig, updateConfig, stats, DISCLAIMER, CAPABILITY_LABELS };
