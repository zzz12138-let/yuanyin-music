/**
 * 媒体地址解析。
 * 后端已返回带签名的 /api/media/... 地址，开发环境由 vite 代理转发。
 */
const FILE_BASE = (import.meta.env.VITE_FILE_BASE || '').replace(/\/+$/, '');

export function fileUrl(path) {
  if (!path) return '';
  if (/^https?:\/\//i.test(path) || path.startsWith('data:')) return path;
  if (path.startsWith('/api/')) return `${FILE_BASE}${path}`;
  return `${FILE_BASE}${path}`;
}

export default fileUrl;
