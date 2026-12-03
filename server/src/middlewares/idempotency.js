/**
 * v0.23.1 发布类接口 10 秒幂等：
 * 同一用户对同一路由、同一请求体（作品含上传文件）重复提交时复用首次成功响应，
 * 避免网络重试造成重复评论/帖子/私信/作品。
 */
const crypto = require('crypto');

const WINDOW_MS = 10 * 1000;
const store = new Map();

function stable(value) {
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(stable);
  return Object.keys(value)
    .sort()
    .reduce((acc, key) => {
      acc[key] = stable(value[key]);
      return acc;
    }, {});
}

function cleanup() {
  const now = Date.now();
  for (const [key, entry] of store) {
    if (entry.expires <= now) store.delete(key);
  }
}

function idempotency(req, res, next) {
  if (!req.user?.user_id) return next();
  cleanup();
  const body = stable(req.body || {});
  const files = Array.isArray(req.files) ? req.files : req.file ? [req.file] : [];
  const file = files
    .map((item) => `${item.fieldname || ''}:${item.originalname || ''}:${item.size || 0}`)
    .sort()
    .join('|');
  const digest = crypto
    .createHash('sha1')
    .update(JSON.stringify(body))
    .update(file)
    .digest('hex');
  const key = `${req.user.user_id}:${req.method}:${req.baseUrl}${req.path}:${digest}`;
  const now = Date.now();
  const cached = store.get(key);
  if (cached && cached.response) {
    res.setHeader('X-Idempotent-Replay', '1');
    return res.status(cached.status).json(cached.response);
  }
  if (cached) return next();

  const entry = { expires: now + WINDOW_MS, response: null };
  store.set(key, entry);

  const originalJson = res.json.bind(res);
  res.json = (payload) => {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      entry.response = payload;
      entry.status = res.statusCode;
    } else {
      store.delete(key);
    }
    return originalJson(payload);
  };
  res.on('finish', () => {
    if (res.statusCode >= 400) store.delete(key);
  });
  next();
}

idempotency.clear = () => {
  const count = store.size;
  store.clear();
  return count;
};

module.exports = idempotency;
