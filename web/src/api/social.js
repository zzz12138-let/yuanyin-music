import request from './request';

// 评论
export const getComments = (targetType, targetId, params = {}) =>
  request.get('/comments', { params: { targetType, targetId, ...params } });
export const createComment = (data) => request.post('/comments', data);
export const deleteComment = (id) => request.delete(`/comments/${id}`);
export const likeComment = (id) => request.post(`/comments/${id}/like`);
export const unlikeComment = (id) => request.delete(`/comments/${id}/like`);
export const pinComment = (id, pinned) => request.put(`/comments/${id}/pin`, { pinned });
export const toggleComments = (targetType, targetId, enabled) =>
  request.put('/comments/settings', { targetType, targetId, enabled });

// 关注
export const getFollowStatus = (userId) => request.get(`/follows/${userId}/status`);
export const followUser = (userId) => request.post(`/follows/${userId}`);
export const unfollowUser = (userId) => request.delete(`/follows/${userId}`);
export const getFollowStats = (userId) => request.get(`/follows/${userId}/stats`);
export const getFollowing = (userId, params) => request.get(`/follows/${userId}/following`, { params });
export const getFollowers = (userId, params) => request.get(`/follows/${userId}/followers`, { params });
export const getFeed = (params) => request.get('/follows/feed', { params });

// 用户搜索（@ 提及）
export const searchUsers = (keyword) => request.get('/users/search', { params: { keyword } });

export const getPublicProfile = (id) => request.get(`/users/${id}`);
