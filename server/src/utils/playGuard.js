/**
 * 播放量防刷（MVP 内存实现，单机有效；重启后计数清零）
 *
 * 三层规则（数值统一在 constants.PLAY_ANTI_SPAM）：
 * 1. 同一用户同一作品，60 秒内最多计数 1 次；
 * 2. 同一用户同一作品，24 小时内最多计数 5 次；
 * 3. 同一 IP，1 分钟内最多上报 200 次（仅作极端兜底，统计全部上报）。
 *
 * 任意一层超限都返回 false：调用方照常返回成功、不增加播放量，前端无感知。
 * 正常播放不受影响——满 8 秒的判定仍由前端播放器负责。
 */
const { PLAY_ANTI_SPAM } = require('./constants');

const dedupAt = new Map(); // `${userId}:${demoId}` -> 上次计数时间戳
const dailyCount = new Map(); // `${userId}:${demoId}` -> { count, resetAt }
const ipCount = new Map(); // `ip:${ip}` -> { count, resetAt }

/**
 * 固定窗口计数。超限后仍继续累加，避免窗口内反复试探。
 */
function bump(map, key, max, windowMs) {
  const now = Date.now();
  const record = map.get(key);

  if (!record || now >= record.resetAt) {
    map.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }

  record.count += 1;
  return record.count <= max;
}

function shouldCount(userId, demoId, ip) {
  const now = Date.now();
  const demoKey = `${userId}:${demoId}`;

  // 1. IP 维度：按上报频率统计，超限直接不计数
  if (ip && !bump(ipCount, `ip:${ip}`, PLAY_ANTI_SPAM.IP_MAX, PLAY_ANTI_SPAM.IP_WINDOW_MS)) {
    return false;
  }

  // 2. 60 秒去重
  const last = dedupAt.get(demoKey);
  if (last && now - last < PLAY_ANTI_SPAM.DEDUP_SECONDS * 1000) return false;

  // 3. 单作品日上限
  if (!bump(dailyCount, demoKey, PLAY_ANTI_SPAM.DAILY_MAX, PLAY_ANTI_SPAM.DAILY_WINDOW_MS)) {
    return false;
  }

  dedupAt.set(demoKey, now);
  return true;
}

// 定期清理过期键，避免长期运行内存增长
const timer = setInterval(() => {
  const now = Date.now();
  for (const [key, time] of dedupAt) {
    if (now - time > PLAY_ANTI_SPAM.DEDUP_SECONDS * 1000 * 2) dedupAt.delete(key);
  }
  for (const [key, record] of dailyCount) {
    if (now >= record.resetAt) dailyCount.delete(key);
  }
  for (const [key, record] of ipCount) {
    if (now >= record.resetAt) ipCount.delete(key);
  }
}, 10 * 60 * 1000);
timer.unref();

module.exports = { shouldCount };
