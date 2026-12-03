import request from './request';

export const getConversations = () => request.get('/messages/conversations');
export const getMessages = (userId, params) => request.get(`/messages/${userId}`, { params });
export const sendMessage = (data) => request.post('/messages', data);
export const deleteConversation = (userId) => request.delete(`/messages/conversations/${userId}`);
export const deleteMessage = (id) => request.delete(`/messages/${id}`);
export const getMessageUnread = () => request.get('/messages/unread');
