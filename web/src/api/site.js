import request from './request';

export const getSiteStatus = () => request.get('/site/status');
