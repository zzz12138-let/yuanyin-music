import { defineStore } from 'pinia';
import * as authApi from '@/api/auth';
import * as userApi from '@/api/user';

const TOKEN_KEY = 'yy_token';

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: localStorage.getItem(TOKEN_KEY) || '',
    user: null,
  }),
  getters: {
    isLoggedIn: (state) => Boolean(state.token),
    isAdmin: (state) => Boolean(state.user?.isAdmin),
    displayName: (state) => state.user?.nickname || state.user?.username || '',
  },
  actions: {
    setSession(token, user) {
      this.token = token;
      this.user = user;
      localStorage.setItem(TOKEN_KEY, token);
    },
    async login(payload) {
      const data = await authApi.login(payload);
      this.setSession(data.token, data.user);
      return data;
    },
    async register(payload) {
      const data = await authApi.register(payload);
      this.setSession(data.token, data.user);
      return data;
    },
    async fetchMe() {
      const data = await userApi.getMe();
      this.user = data;
      return data;
    },
    setUser(user) {
      this.user = user;
    },
    logout() {
      this.token = '';
      this.user = null;
      localStorage.removeItem(TOKEN_KEY);
    },
  },
});
