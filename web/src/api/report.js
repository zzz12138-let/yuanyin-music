import request from './request';

export const createReport = (data) => request.post('/reports', data);

export const getMyReports = (params) => request.get('/reports/mine', { params });
