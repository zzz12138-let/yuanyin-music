import request from './request';

export const uploadPostImages = (files) => {
  const form = new FormData();
  files.forEach((file) => form.append('images', file));
  return request.post('/uploads/images', form, { timeout: 60000 });
};

export const getPrivacy = () => request.get('/privacy');
export const updatePrivacy = (data) => request.put('/privacy', data);
export const getBlacklist = () => request.get('/blacklist');
export const blockUser = (id) => request.post(`/blacklist/${id}`);
export const unblockUser = (id) => request.delete(`/blacklist/${id}`);
