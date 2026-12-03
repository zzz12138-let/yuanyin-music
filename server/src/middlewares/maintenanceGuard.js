/**
 * 站点维护模式守卫。
 * 维护开启后仅放行健康检查、站点状态与登录（便于管理员进入后台），
 * 管理员 token 可正常访问全部接口；其余请求统一 503。
 */
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const settingService = require('../services/settingService');
const userModel = require('../models/userModel');

const ALLOW_PATHS = new Set(['/health', '/site/status', '/auth/login']);

async function maintenanceGuard(req, res, next) {
  try {
    if (ALLOW_PATHS.has(req.path)) return next();

    const settings = await settingService.getSettings();
    if (settings.maintenance_mode !== '1') return next();

    const header = req.headers.authorization || '';
    if (header.startsWith('Bearer ')) {
      try {
        const payload = jwt.verify(header.slice(7), env.jwt.secret);
        const user = payload.uid ? await userModel.findById(payload.uid) : null;
        if (user && Number(user.is_admin) === 1 && Number(user.status) !== 2) return next();
      } catch {
        /* token 无效则按普通访客处理 */
      }
    }

    return res.status(503).json({
      code: 503,
      message: '站点正在维护升级，稍后回来吧',
      data: { maintenance: true },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { maintenanceGuard };
