/**
 * v0.11 日志：
 * - 控制台输出
 * - 按天分文件：access / error / admin
 * - 自动清理 30 天前的日志
 */
const fs = require('fs');
const path = require('path');
const env = require('../config/env');

const LOG_DIR = path.join(env.serverRoot, 'logs');
fs.mkdirSync(LOG_DIR, { recursive: true });

const stamp = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
const dayKey = () => new Date().toISOString().slice(0, 10);

function formatArg(arg) {
  if (arg instanceof Error) return arg.stack || arg.message;
  if (typeof arg === 'object' && arg !== null) {
    try {
      return JSON.stringify(arg);
    } catch {
      return String(arg);
    }
  }
  return String(arg);
}

function write(prefix, level, args) {
  const line = `[${stamp()}] [${level}] ${args.map(formatArg).join(' ')}\n`;
  fs.appendFile(path.join(LOG_DIR, `${prefix}-${dayKey()}.log`), line, () => {});
}

const info = (...args) => {
  console.log(`[${stamp()}] [INFO]`, ...args);
  write('access', 'INFO', args);
};

const access = (...args) => {
  write('access', 'ACCESS', args);
};

const warn = (...args) => {
  console.warn(`[${stamp()}] [WARN]`, ...args);
  write('error', 'WARN', args);
};

const error = (message, err) => {
  console.error(`[${stamp()}] [ERROR]`, message);
  if (err && err.stack) console.error(err.stack);
  write('error', 'ERROR', [message, err]);
};

const admin = (...args) => {
  console.log(`[${stamp()}] [ADMIN]`, ...args);
  write('admin', 'ADMIN', args);
};

const debug = (...args) => {
  if (env.debug) console.log(`[${stamp()}] [DEBUG]`, ...args);
};

/** 敏感字段脱敏，避免日志泄露密码/验证码 */
function mask(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const clone = Array.isArray(obj) ? [...obj] : { ...obj };
  const SENSITIVE = ['password', 'oldPassword', 'newPassword', 'confirmPassword', 'code', 'token'];
  for (const key of Object.keys(clone)) {
    if (SENSITIVE.includes(key)) clone[key] = '***';
    else if (clone[key] && typeof clone[key] === 'object' && !Buffer.isBuffer(clone[key])) clone[key] = mask(clone[key]);
  }
  return clone;
}

/** 清理 N 天前的日志文件 */
function cleanupOldLogs(days = 30) {
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  fs.readdir(LOG_DIR, (err, files) => {
    if (err) return;
    files
      .filter((file) => file.endsWith('.log'))
      .forEach((file) => {
        const target = path.join(LOG_DIR, file);
        fs.stat(target, (statErr, stat) => {
          if (!statErr && stat.mtimeMs < cutoff) fs.unlink(target, () => {});
        });
      });
  });
}

module.exports = { info, access, warn, error, admin, debug, mask, cleanupOldLogs, LOG_DIR };
