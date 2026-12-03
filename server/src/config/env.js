/**
 * 环境变量统一入口。
 * 所有配置只在这里读取一次，业务代码禁止直接访问 process.env。
 */
const path = require('path');
const dotenv = require('dotenv');
const SERVER_ROOT_DIR = path.resolve(__dirname, '../..');
const NODE_MODE = process.env.NODE_ENV || 'development';
// 优先读取 .env.<mode>，不存在时回退 .env；已存在的变量不会被覆盖
dotenv.config({ path: path.join(SERVER_ROOT_DIR, `.env.${NODE_MODE}`) });
dotenv.config({ path: path.join(SERVER_ROOT_DIR, '.env') });

const SERVER_ROOT = path.resolve(__dirname, '../..');
const raw = process.env;
const bool = (v, fallback = false) => (v === undefined ? fallback : String(v).toLowerCase() === 'true');
const int = (v, fallback) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : fallback;
};

const uploadRoot = path.isAbsolute(raw.UPLOAD_ROOT || '')
  ? raw.UPLOAD_ROOT
  : path.join(SERVER_ROOT, raw.UPLOAD_ROOT || 'uploads');

const baseUrl = (raw.FILE_BASE_URL || `http://localhost:${int(raw.PORT, 3000)}`).replace(/\/+$/, '');

module.exports = {
  serverRoot: SERVER_ROOT,
  port: int(raw.PORT, 3000),
  nodeEnv: raw.NODE_ENV || 'development',
  debug: bool(raw.DEBUG, true),
  db: {
    host: raw.DB_HOST || '127.0.0.1',
    port: int(raw.DB_PORT, 3306),
    user: raw.DB_USER || 'root',
    password: raw.DB_PASSWORD || '',
    database: raw.DB_NAME || 'yuanyin_music',
    connectionLimit: 10,
  },
  jwt: {
    secret: raw.JWT_SECRET || 'dev_only_secret_change_me',
    expiresIn: raw.JWT_EXPIRES_IN || '7d',
  },
  corsOrigins: (raw.CORS_ORIGIN || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean),
  upload: {
    root: uploadRoot,
    tmpDir: path.join(uploadRoot, '.tmp'),
    audioDir: path.join(uploadRoot, 'audio'),
    coverDir: path.join(uploadRoot, 'cover'),
    avatarDir: path.join(uploadRoot, 'avatar'),
    baseUrl,
  },
  sms: {
    defaultCode: raw.DEFAULT_SMS_CODE || '123456',
  },
};
