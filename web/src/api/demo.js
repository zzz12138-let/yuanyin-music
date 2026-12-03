import request from './request';

export const listDemos = (params) => request.get('/demos', { params });
export const listMine = (params) => request.get('/demos/mine/list', { params });
export const listRecycle = () => request.get('/demos/recycle/list');
export const getDemo = (id) => request.get(`/demos/${id}`);
export const removeDemo = (id) => request.delete(`/demos/${id}`);
export const restoreDemo = (id) => request.post(`/demos/${id}/restore`);
export const purgeDemo = (id) => request.delete(`/demos/${id}/permanent`);
export const reportPlay = (id, shareKey) => request.post(`/demos/${id}/play`, { shareKey });
export const getAvailability = (ids) => request.get('/demos/availability', { params: { ids: ids.join(',') } });
export const getDownloadUrl = (id) => request.get(`/demos/${id}/download`);

export const createShare = (id, expireDays) => request.post(`/demos/${id}/share`, { expireDays });
export const getShare = (id) => request.get(`/demos/${id}/share`);
export const revokeShare = (id) => request.delete(`/demos/${id}/share`);
export const accessShare = (key) => request.get(`/shares/${key}`);

export const getPublicUser = (id) => request.get(`/users/${id}`);
export const getPublicUserDemos = (id, params) => request.get(`/users/${id}/demos`, { params });
export const getUserDynamics = (id, params) => request.get(`/users/${id}/dynamics`, { params });

function buildForm(payload, { audio, cover } = {}) {
  const form = new FormData();
  Object.entries(payload).forEach(([key, value]) => {
    if (value === undefined || value === null) return;
    form.append(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
  });
  if (audio) form.append('audio', audio);
  if (cover) form.append('cover', cover);
  return form;
}

export function publishDemo(payload, files, onProgress) {
  return request.post('/demos', buildForm(payload, files), {
    timeout: 5 * 60 * 1000,
    onUploadProgress: (e) => onProgress?.(e),
  });
}

export function updateDemoStatus(id, isPublic) {
  return request.put(`/demos/${id}/status`, { isPublic });
}

export function updateDemo(id, payload, files, onProgress) {
  return request.put(`/demos/${id}`, buildForm(payload, files), {
    timeout: 5 * 60 * 1000,
    onUploadProgress: (e) => onProgress?.(e),
  });
}
