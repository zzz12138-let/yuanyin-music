import request from './request';

export const getMe = () => request.get('/user/me');
export const updateNickname = (nickname) => request.put('/user/nickname', { nickname });
export const updatePassword = (payload) => request.put('/user/password', payload);
export const updateProfile = (bio) => request.put('/user/profile', { bio });
export const updateTags = (tags) => request.put('/user/tags', { tags });
export const exportMyData = () => request.get('/user/export');
export const deactivate = () => request.post('/user/deactivate', { confirm: true });
export const cancelDeactivate = () => request.post('/user/deactivate/cancel');

export function uploadAvatar(file, onProgress) {
  const form = new FormData();
  form.append('avatar', file);
  return request.post('/user/avatar', form, {
    timeout: 60000,
    onUploadProgress: (e) => onProgress?.(e),
  });
}

export const updateQuizNotify = (enabled) => request.put('/user/quiz-notify', { enabled });
