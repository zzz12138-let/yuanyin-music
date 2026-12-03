import request from './request';

export const getMyCollections = () => request.get('/collections/mine');
export const getUserCollections = (userId) => request.get(`/collections/user/${userId}`);
export const getCollection = (id) => request.get(`/collections/${id}`);
export const createCollection = (data) => request.post('/collections', data);
export const updateCollection = (id, data) => request.put(`/collections/${id}`, data);
export const deleteCollection = (id) => request.delete(`/collections/${id}`);
export const addCollectionItem = (id, demoId) => request.post(`/collections/${id}/items`, { demoId });
export const removeCollectionItem = (id, demoId) => request.delete(`/collections/${id}/items/${demoId}`);
export const orderCollection = (id, demoIds) => request.put(`/collections/${id}/order`, { demoIds });

export const getSharedCollection = (key) => request.get(`/collections/shared/${key}`);
export const getTrashCollections = () => request.get('/collections/trash');
export const restoreCollection = (id) => request.post(`/collections/${id}/restore`);
export const permanentlyDeleteCollection = (id) => request.delete(`/collections/${id}/permanent`);
export const getCollectionShare = (id) => request.get(`/collections/${id}/share`);
export const createCollectionShare = (id, days) => request.post(`/collections/${id}/share`, { days });
export const revokeCollectionShare = (id) => request.delete(`/collections/${id}/share`);
