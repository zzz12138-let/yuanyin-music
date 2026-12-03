/**
 * 文本净化：移除 HTML 标签与控制字符，保留正常文案与换行。
 * 前端仍使用 Vue 文本插值，双重避免脚本注入。
 */
function sanitizeText(value) {
  if (value === undefined || value === null) return value;
  return String(value)
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
}

module.exports = { sanitizeText };
