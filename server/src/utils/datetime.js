/**
 * 时间统一处理：
 * - 数据库返回 Date 对象，接口统一输出 ISO 8601
 * - 冷却期计算统一使用毫秒时间差
 */
const { DAY_MS } = require('./constants');

function toDate(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const normalized = String(value).includes('T') ? String(value) : String(value).replace(' ', 'T');
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Date/字符串 -> ISO 8601；空值返回 null */
function toIso(value) {
  const date = toDate(value);
  return date ? date.toISOString() : null;
}

/** 注册至今的创作天数（包含注册当天） */
function daysSince(value) {
  const date = toDate(value);
  if (!date) return 0;
  return Math.max(1, Math.floor((Date.now() - date.getTime()) / DAY_MS) + 1);
}

module.exports = { toDate, toIso, daysSince };
