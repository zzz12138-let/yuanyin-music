import request from './request';

export const getNotifications = (params) => request.get('/notifications', { params });
export const getNotificationUnread = () => request.get('/notifications/unread');
export const markNotificationRead = (id) => request.put(`/notifications/${id}/read`);
export const markAllNotificationsRead = (params) => request.put('/notifications/read-all', null, { params });
