import request from './request';

export const sendSms = (phone) => request.post('/auth/sms/send', { phone });
export const register = (payload) => request.post('/auth/register', payload);
export const login = (payload) => request.post('/auth/login', payload);
export const resetPassword = (payload) => request.post('/auth/reset-password', payload);
export const checkUsername = (username) => request.get('/auth/check-username', { params: { username } });
