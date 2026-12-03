/**
 * 统一请求封装：
 * - 自动携带 token
 * - 统一解包 { code, message, data }
 * - 401 自动清理登录态并跳转登录页
 * - 统一错误提示
 */
import axios from 'axios';
import { ElMessage } from 'element-plus';
import { appPath } from '@/utils/appUrl';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
const service = axios.create({
  baseURL: API_BASE,
  timeout: 30000,
});

let redirecting = false;

service.interceptors.request.use((config) => {
  const token = localStorage.getItem('yy_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

service.interceptors.response.use(
  (response) => {
    if (response.config?.responseType === 'blob') return response.data;
    const body = response.data;
    if (body && body.code === 200) return body.data;
    const message = body?.message || '请求失败';
    ElMessage.error(message);
    return Promise.reject(new Error(message));
  },
  (error) => {
    const status = error.response?.status;
    const body = error.response?.data;
    let message = body?.message;

    if (!message) {
      if (error.code === 'ECONNABORTED') message = '请求超时，请稍后重试';
      else if (!error.response) message = '网络好像开小差了，稍后再试试吧';
      else message = '请求失败，请稍后重试';
    }

    // v0.12：维护模式统一由全屏公告承接，不再逐条弹出错误提示
    if (status === 503 && body?.data?.maintenance) {
      window.dispatchEvent(new CustomEvent('yy:maintenance'));
      return Promise.reject(error);
    }

    if (status === 401) {
      localStorage.removeItem('yy_token');
      const basePath = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
      const rawPath = window.location.pathname;
      const path = basePath && rawPath.startsWith(basePath) ? rawPath.slice(basePath.length) || '/' : rawPath;
      const onAuthPage = ['/login', '/register', '/forgot-password'].some((p) => path.startsWith(p));
      if (onAuthPage) {
        // 登录页内的 401 是账号密码错误，只提示，不刷新页面
        ElMessage.error(message);
      } else if (!redirecting) {
        redirecting = true;
        ElMessage.error(message);
        const current = path + window.location.search;
        window.setTimeout(() => {
          window.location.href = `${appPath('/login')}?redirect=${encodeURIComponent(current)}`;
        }, 300);
      }
    } else {
      ElMessage.error(message);
    }
    return Promise.reject(error);
  }
);

export default service;
