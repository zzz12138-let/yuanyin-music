import request from './request';

export const getRecruits = (params) => request.get('/recruits', { params });
export const getMyRecruits = () => request.get('/recruits/mine');
export const getRecruit = (id) => request.get(`/recruits/${id}`);
export const createRecruit = (data) => request.post('/recruits', data);
export const updateRecruit = (id, data) => request.put(`/recruits/${id}`, data);
export const deleteRecruit = (id) => request.delete(`/recruits/${id}`);
export const setRecruitStatus = (id, status, resultDemoId) =>
  request.put(`/recruits/${id}/status`, { status, resultDemoId });
export const setRecruitResults = (id, demoIds) => request.put(`/recruits/${id}/results`, { demoIds });
export const reactivateRecruit = (id) => request.put(`/recruits/${id}/reactivate`);
export const applyRecruit = (id, content) => request.post(`/recruits/${id}/apply`, { content });
