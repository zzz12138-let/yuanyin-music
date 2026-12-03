/**
 * GitHub Pages 子路径地址工具。
 * BASE_URL 在开发环境为 /，在 Pages 为 /<repo>/。
 */
const BASE = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');

export function appPath(path = '') {
  const normalized = path ? (path.startsWith('/') ? path : `/${path}`) : '';
  return `${BASE}${normalized}` || '/';
}

export function appUrl(path = '') {
  return `${window.location.origin}${appPath(path)}`;
}

export default appUrl;
