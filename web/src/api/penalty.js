import request from './request';

export const getMyPenalties = () => request.get('/penalties/mine');
export const appealPenalty = (id, content) => request.post(`/penalties/${id}/appeal`, { content });

export const adminListPenalties = (params) => request.get('/manage-inner/penalties', { params });
export const adminCreatePenalty = (data) => request.post('/manage-inner/penalties', data);
export const adminListAppeals = (params) => request.get('/manage-inner/appeals', { params });
export const adminHandleAppeal = (id, status) => request.put(`/manage-inner/appeals/${id}`, { status });

export const publicAppeal = (data) => request.post('/appeals/public', data);
