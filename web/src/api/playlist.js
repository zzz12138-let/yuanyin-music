import request from './request';

export const listPlaylists = (params) => request.get('/playlists', { params });
export const getPlaylist = (id) => request.get(`/playlists/${id}`);
export const createPlaylist = (payload) => request.post('/playlists', payload);
export const removePlaylist = (id) => request.delete(`/playlists/${id}`);
export const restorePlaylist = (id) => request.post(`/playlists/${id}/restore`);
export const addPlaylistItem = (id, demoId) => request.post(`/playlists/${id}/items`, { demoId });
export const removePlaylistItem = (id, demoId) => request.delete(`/playlists/${id}/items/${demoId}`);
export const reorderPlaylist = (id, demoIds) => request.put(`/playlists/${id}/reorder`, { demoIds });
export const togglePlaylistCollect = (id) => request.post(`/playlists/${id}/collect`);
