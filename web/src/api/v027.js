import request from './request';

/* 创作者自定义答题 */
export const listCreatorQuiz = (demoId) => request.get(`/demos/${demoId}/quiz`);
export const createCreatorQuiz = (demoId, payload) => request.post(`/demos/${demoId}/quiz`, payload);
export const updateCreatorQuiz = (demoId, quizId, payload) => request.put(`/demos/${demoId}/quiz/${quizId}`, payload);
export const deleteCreatorQuiz = (demoId, quizId) => request.delete(`/demos/${demoId}/quiz/${quizId}`);
export const answerCreatorQuiz = (demoId, quizId, selectedIndex) => request.post(`/demos/${demoId}/quiz/${quizId}/answer`, { selectedIndex });
export const getCreatorQuizStats = (demoId) => request.get(`/demos/${demoId}/quiz/stats`);

/* 主题挑战答题 */
export const getChallengeQuiz = (challengeId) => request.get(`/challenges/${challengeId}/quiz`);
export const answerChallengeQuiz = (challengeId, quizId, selectedIndex) => request.post(`/challenges/${challengeId}/quiz/answer`, { quizId, selectedIndex });
export const getChallengeQuizMe = (challengeId) => request.get(`/challenges/${challengeId}/quiz/me`);
export const getAdminChallengeQuiz = (challengeId) => request.get(`/manage-inner/challenges/${challengeId}/quiz`);
export const generateChallengeQuiz = (challengeId, count) => request.post(`/manage-inner/challenges/${challengeId}/quiz/generate`, { count });
export const deleteChallengeQuiz = (challengeId, quizId) => request.delete(`/manage-inner/challenges/${challengeId}/quiz/${quizId}`);

/* 共创接力 */
export const listRelays = (params) => request.get('/relays', { params });
export const getRelay = (id) => request.get(`/relays/${id}`);
export const createGlobalRelay = (payload) => request.post('/manage-inner/relays', payload);
export const createCommunityRelay = (communityId, payload) => request.post(`/communities/${communityId}/relays`, payload);
export const updateRelayStatus = (id, status) => request.put(`/manage-inner/relays/${id}/status`, { status });
export const joinRelay = (id) => request.post(`/relays/${id}/join`);
export function submitRelaySegment(id, { audio, note }) {
  const form = new FormData();
  form.append('audio', audio);
  if (note) form.append('note', note);
  return request.post(`/relays/${id}/segments`, form, { timeout: 5 * 60 * 1000 });
}

/* 大模型进阶助手 */
export const getAiStatus = () => request.get('/ai/status');
export const getAiQuota = () => request.get('/ai/quota');
export const runAi = (capability, payload) => request.post(`/ai/${capability}`, payload, { timeout: 60000 });

/* 后台：功能开关 / 大模型配置 */
export const getFeatureFlags = () => request.get('/manage-inner/features');
export const updateFeatureFlag = (name, enabled) => request.put('/manage-inner/features', { name, enabled });
export const getAiConfig = () => request.get('/manage-inner/ai/config');
export const updateAiConfig = (payload) => request.put('/manage-inner/ai/config', payload);
export const getAiStats = (days = 7) => request.get('/manage-inner/ai/stats', { params: { days } });
