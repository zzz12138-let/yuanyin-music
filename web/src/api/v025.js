import request from './request';

/* 版本 */
export const listVersions = (demoId) => request.get(`/demos/${demoId}/versions`);
export const playVersion = (demoId, versionNo) => request.get(`/demos/${demoId}/versions/${versionNo}/play`);
export function createVersion(demoId, { audio, note }) {
  const form = new FormData();
  form.append('audio', audio);
  if (note) form.append('note', note);
  return request.post(`/demos/${demoId}/versions`, form, { timeout: 5 * 60 * 1000 });
}
export const deleteVersion = (demoId, versionId) => request.delete(`/demos/${demoId}/versions/${versionId}`);

/* 留言板 */
export const listGuestbook = (userId, params) => request.get(`/users/${userId}/guestbook`, { params });
export const createGuestbook = (userId, content) => request.post(`/users/${userId}/guestbook`, { content });
export const deleteGuestbook = (id) => request.delete(`/guestbook/${id}`);
export const pinGuestbook = (userId, guestbookId, pinned) => request.put(`/users/${userId}/guestbook/pin`, { guestbookId, pinned });
export const switchGuestbook = (userId, enabled) => request.put(`/users/${userId}/guestbook/switch`, { enabled });

/* 收藏备注 */
export const listNotes = (keyword) => request.get('/collections/notes', { params: { keyword } });
export const saveNote = (demoId, content) => request.put('/collections/note', { demoId, content });
export const deleteNote = (demoId) => request.delete(`/collections/note/${demoId}`);

/* 工具箱 */
export const getToolQuota = () => request.get('/tools/quota');
export function runTagTool(audio) { const form = new FormData(); form.append('audio', audio); return request.post('/tools/tags', form, { timeout: 60000 }); }
export function runBpmTool(audio) { const form = new FormData(); form.append('audio', audio); return request.post('/tools/bpm', form, { timeout: 60000 }); }
export const runLyricsTool = (payload) => request.post('/tools/lyrics', payload);
export const sendToolFeedback = (tool, useful) => request.post('/tools/feedback', { tool, useful });

/* 挑战 */
export const listChallenges = () => request.get('/challenges');
export const getChallenge = (id) => request.get(`/challenges/${id}`);
export const submitChallenge = (id, demoId) => request.post(`/challenges/${id}/entries`, { demoId });
export const createChallenge = (payload) => request.post('/manage-inner/challenges', payload);
export const updateChallenge = (id, payload) => request.put(`/manage-inner/challenges/${id}`, payload);
export const featureChallengeEntry = (id, demoId, featured) => request.put(`/manage-inner/challenges/${id}/feature`, { demoId, featured });

/* 标签聚合 */
export const getTagAggregate = (name, params) => request.get(`/tags/${encodeURIComponent(name)}/aggregate`, { params });

/* 手记 */
export const getJournal = (demoId) => request.get(`/demos/${demoId}/journal`);
export const saveJournal = (demoId, content, images) => request.put(`/demos/${demoId}/journal`, { content, images });
export const deleteJournal = (demoId) => request.delete(`/demos/${demoId}/journal`);
