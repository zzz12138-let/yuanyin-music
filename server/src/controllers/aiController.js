/** v0.27 大模型进阶助手接口。 */
const aiService = require('../services/aiService');
const { ok, badRequest } = require('../utils/http');
const { AI_CAPABILITIES } = require('../utils/constants');

async function status(req, res) {
  return ok(res, { ...(await aiService.status()), quota: await aiService.quota(req.user.user_id) });
}

async function quota(req, res) {
  return ok(res, { ...(await aiService.quota(req.user.user_id)), status: await aiService.status() });
}

async function call(req, res) {
  const capability = String(req.params.capability || '');
  if (!AI_CAPABILITIES.includes(capability)) throw badRequest('不支持的能力');
  return ok(res, await aiService.call(req.user.user_id, capability, req.body, { ip: req.ip }));
}

module.exports = { status, quota, call };
