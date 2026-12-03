import request from './request';

export const listUsers = (params) => request.get('/manage-inner/users', { params });
export const setUserStatus = (id, status, purgeContent = false) => request.put(`/manage-inner/users/${id}/status`, { status, purgeContent });
export const resetUserPassword = (id, password) => request.put(`/manage-inner/users/${id}/password`, { password });
export const batchUsers = (ids, action) => request.post('/manage-inner/users/batch', { ids, action });

export const listAdminDemos = (params) => request.get('/manage-inner/demos', { params });
export const setDemoPublic = (id, isPublic) => request.put(`/manage-inner/demos/${id}/public`, { isPublic });
export const setDemoFeatured = (id, featured) => request.put(`/manage-inner/demos/${id}/featured`, { featured });
export const adminDeleteDemo = (id) => request.delete(`/manage-inner/demos/${id}`);
export const adminPurgeDemo = (id) => request.delete(`/manage-inner/demos/${id}/purge`);
export const batchDemos = (ids, action) => request.post('/manage-inner/demos/batch', { ids, action });

export const listReports = (params) => request.get('/manage-inner/reports', { params });
export const batchReports = (ids, action) => request.post('/manage-inner/reports/batch', { ids, action });
export const updateReportStatus = (id, status, extra = {}) => request.put(`/manage-inner/reports/${id}`, { status, ...extra });

export const getSystemSettings = () => request.get('/manage-inner/settings');
export const updateSystemSetting = (key, value) => request.put('/manage-inner/settings', { key, value });
export const listAdminLogs = (params) => request.get('/manage-inner/logs', { params });
export const listSensitiveLogs = (params) => request.get('/manage-inner/sensitive-logs', { params });
export const listSensitiveWords = (params) => request.get('/manage-inner/sensitive-words', { params });
export const createSensitiveWord = (word, category) => request.post('/manage-inner/sensitive-words', { word, category });
export const importSensitiveWords = (words, category) => request.post('/manage-inner/sensitive-words/batch', { words, category });
export const deleteSensitiveWord = (id) => request.delete(`/manage-inner/sensitive-words/${id}`);
export const getAdminDashboard = () => request.get('/manage-inner/dashboard');
export const getAdminSystem = () => request.get('/manage-inner/system');
export const resetAdminRateLimit = () => request.post('/manage-inner/system/reset-rate-limit');
export const cleanupAdminLogs = () => request.post('/manage-inner/system/cleanup-logs');
export const cleanupAdminExpired = () => request.post('/manage-inner/system/cleanup-expired');
export const exportDailyReport = () => request.get('/manage-inner/reports/daily.csv', { responseType: 'blob' });
export const listAdminComments = (params) => request.get('/manage-inner/comments', { params });
export const listAdminPosts = (params) => request.get('/manage-inner/posts', { params });
export const batchContents = (type, ids) => request.post(`/manage-inner/${type === 'comment' ? 'comments' : 'posts'}/batch`, { type, ids });
