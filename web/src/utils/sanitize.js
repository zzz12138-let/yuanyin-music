/**
 * 基础 XSS 防护：所有用户输入的纯文本在渲染前转义。
 * Vue 模板默认已转义，此函数用于 v-html 场景（如歌词换行展示）。
 */
const ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(input) {
  return String(input ?? '').replace(/[&<>"']/g, (char) => ESCAPE_MAP[char]);
}

/** 保留换行的安全文本 HTML */
export function safeMultiline(input) {
  return escapeHtml(input).replace(/\n/g, '<br />');
}
