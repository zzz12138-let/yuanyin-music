import request from './request';

export const listCollects = (params) => request.get('/collects', { params });
export const toggleCollect = (demoId) => request.post(`/collects/${demoId}`);
