/**
 * 冷却期 / 冷静期的时间计算。
 * 统一按毫秒时间差精确计算，避免按自然日取整造成提前解锁。
 */
const { DAY_MS, MINUTE_MS } = require('./constants');

function toDate(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(String(value).replace(' ', 'T'));
  return Number.isNaN(d.getTime()) ? null : d;
}

/** 距离 lastTime 满足 cooldownDays 还差多少毫秒（<=0 表示已满足） */
function remainingMs(lastTime, cooldownDays) {
  const last = toDate(lastTime);
  if (!last) return 0;
  return last.getTime() + cooldownDays * DAY_MS - Date.now();
}

/** 把剩余毫秒格式化为「X天X小时」/「X小时X分钟」/「X分钟」 */
function humanizeRemaining(ms) {
  if (ms <= 0) return '0分钟';
  const days = Math.floor(ms / DAY_MS);
  const hours = Math.floor((ms % DAY_MS) / (60 * 60 * 1000));
  const minutes = Math.ceil((ms % (60 * 60 * 1000)) / MINUTE_MS);
  if (days > 0) return `${days}天${hours}小时`;
  if (hours > 0) return `${hours}小时${minutes}分钟`;
  return `${Math.max(1, minutes)}分钟`;
}

/** 剩余可操作时间描述 */
function cooldownText(lastTime, cooldownDays, actionName = '操作') {
  const ms = remainingMs(lastTime, cooldownDays);
  if (ms <= 0) return { allowed: true, remainingMs: 0, text: '' };
  return {
    allowed: false,
    remainingMs: ms,
    text: `${actionName}还需等待 ${humanizeRemaining(ms)}`,
  };
}

/** 删除后剩余可恢复天数（向上取整） */
function recycleDaysLeft(deleteTime, days) {
  const ms = remainingMs(deleteTime, days);
  if (ms <= 0) return 0;
  return Math.ceil(ms / DAY_MS);
}

/** 剩余可恢复文案（精确到小时） */
function recycleText(deleteTime, days) {
  const ms = remainingMs(deleteTime, days);
  if (ms <= 0) return '已超过恢复期限，等待系统清理';
  return `剩余 ${humanizeRemaining(ms)}可恢复`;
}

const nowSql = () => new Date();

module.exports = {
  toDate,
  remainingMs,
  humanizeRemaining,
  cooldownText,
  recycleDaysLeft,
  recycleText,
  nowSql,
};
