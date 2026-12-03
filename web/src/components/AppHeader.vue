<template>
  <header class="app-header">
    <div class="header-inner">
      <router-link to="/" class="brand">
        <span class="brand-mark">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8">
            <circle cx="12" cy="12" r="9" />
            <circle cx="12" cy="12" r="3" />
            <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
          </svg>
        </span>
        <span class="brand-name">源起音乐</span>
      </router-link>

      <nav class="main-nav">
        <router-link to="/" class="nav-link" :class="{ active: isHome }">首页</router-link>
        <router-link to="/feed" class="nav-link" :class="{ active: route.path === '/feed' }">关注</router-link>
        <router-link to="/communities" class="nav-link" :class="{ active: route.path.startsWith('/communities') || route.path.startsWith('/community/') }">社群</router-link>
        <router-link to="/recruits" class="nav-link" :class="{ active: route.path.startsWith('/recruits') || route.path.startsWith('/recruit/') }">联合创作</router-link>
        <router-link to="/quiz" class="nav-link quiz-nav" :class="{ active: route.path === '/quiz' }">玩法</router-link>
        <router-link v-if="site.features.TOOLBOX" to="/toolbox" class="nav-link" :class="{ active: route.path === '/toolbox' }">工具</router-link>
        <router-link v-if="site.features.RELAY" to="/relays" class="nav-link" :class="{ active: route.path.startsWith('/relays') }">共创接力</router-link>
        <router-link v-if="site.settings.publishEnabled" to="/publish" class="nav-link" :class="{ active: route.path === '/publish' }">发布</router-link>
        <el-dropdown trigger="hover" @command="onMineCommand">
          <span class="nav-link mine-link" :class="{ active: isMine }">
            我的
            <el-icon class="caret"><ArrowDown /></el-icon>
          </span>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="/my/demos">我的作品</el-dropdown-item>
              <el-dropdown-item command="/my/collects">我的收藏</el-dropdown-item>
              <el-dropdown-item command="/my/playlists">我的歌单</el-dropdown-item>
              <el-dropdown-item command="/my/recycle">作品回收站</el-dropdown-item>
              <el-dropdown-item divided command="/settings">个人设置</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
        <router-link v-if="auth.isAdmin" to="/admin/users" class="nav-link" :class="{ active: route.path.startsWith('/admin') }">
          管理后台
        </router-link>
      </nav>

      <div class="header-right">
        <router-link to="/messages" class="icon-btn" aria-label="私信">
          <el-badge :value="unreadMessages" :hidden="!unreadMessages">
            <el-icon><ChatDotRound /></el-icon>
          </el-badge>
        </router-link>
        <router-link to="/notifications" class="icon-btn" aria-label="消息中心">
          <el-badge :value="unreadNotifications" :hidden="!unreadNotifications">
            <el-icon><Bell /></el-icon>
          </el-badge>
        </router-link>
        <router-link v-if="site.settings.publishEnabled" to="/publish" class="quick-publish">
          <el-icon><Plus /></el-icon>
          <span>发布作品</span>
        </router-link>

        <el-dropdown trigger="click" @command="onCommand">
          <div class="user-chip">
            <el-avatar :size="30" :src="fileUrl(auth.user?.avatar)" alt="用户头像" />
            <span class="user-name">{{ auth.displayName }}</span>
            <el-icon class="caret"><ArrowDown /></el-icon>
          </div>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="/settings">个人设置</el-dropdown-item>
              <el-dropdown-item v-if="auth.isAdmin" command="/admin/users">站长后台</el-dropdown-item>
              <el-dropdown-item divided command="logout">退出登录</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>

        <button class="menu-trigger" type="button" @click="drawer = true">
          <el-icon><Menu /></el-icon>
        </button>
      </div>
    </div>

    <el-drawer v-model="drawer" direction="rtl" size="260px" title="导航">
      <el-menu :default-active="route.path" @select="onMenuSelect">
        <el-menu-item index="/">首页</el-menu-item>
        <el-menu-item index="/feed">关注动态</el-menu-item>
        <el-menu-item index="/messages">私信</el-menu-item>
        <el-menu-item index="/notifications">消息中心</el-menu-item>
        <el-menu-item index="/communities">兴趣社群</el-menu-item>
        <el-menu-item index="/recruits">联合创作</el-menu-item>
        <el-menu-item index="/quiz">听歌识创作者</el-menu-item>
        <el-menu-item v-if="site.features.TOOLBOX" index="/toolbox">创作工具箱</el-menu-item>
        <el-menu-item v-if="site.features.CHALLENGE" index="/challenges">主题挑战</el-menu-item>
        <el-menu-item v-if="site.features.RELAY" index="/relays">共创接力</el-menu-item>
        <el-menu-item index="/rules">社区规则</el-menu-item>
        <el-menu-item v-if="site.settings.publishEnabled" index="/publish">发布作品</el-menu-item>
        <el-menu-item index="/my/demos">我的作品</el-menu-item>
        <el-menu-item index="/my/collects">我的收藏</el-menu-item>
        <el-menu-item index="/my/playlists">我的歌单</el-menu-item>
        <el-menu-item index="/my/recycle">作品回收站</el-menu-item>
        <el-menu-item index="/settings">个人设置</el-menu-item>
        <el-menu-item v-if="auth.isAdmin" index="/admin/users">用户管理</el-menu-item>
        <el-menu-item v-if="auth.isAdmin" index="/admin/challenges">主题挑战</el-menu-item>
        <el-menu-item v-if="auth.isAdmin" index="/admin/demos">作品管理</el-menu-item>
        <el-menu-item v-if="auth.isAdmin" index="/admin/reports">举报处理</el-menu-item>
        <el-menu-item v-if="auth.isAdmin" index="/admin/settings">系统开关</el-menu-item>
        <el-menu-item v-if="auth.isAdmin" index="/admin/ai">大模型助手</el-menu-item>
        <el-menu-item v-if="auth.isAdmin" index="/admin/logs">操作日志</el-menu-item>
      </el-menu>
    </el-drawer>
  </header>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessageBox } from 'element-plus';
import { useAuthStore } from '@/store/auth';
import { useSiteStore } from '@/store/site';
import { fileUrl } from '@/utils/media';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const site = useSiteStore();
const unreadMessages = ref(0);
const unreadNotifications = ref(0);
let unreadTimer = null;

async function loadUnread() {
  try {
    const [{ getMessageUnread }, { getNotificationUnread }] = await Promise.all([
      import('@/api/message'),
      import('@/api/notification'),
    ]);
    const [messages, notifications] = await Promise.all([getMessageUnread(), getNotificationUnread()]);
    unreadMessages.value = messages.total || 0;
    unreadNotifications.value = notifications.total || 0;
  } catch {
    /* 静默失败，不影响导航 */
  }
}

function onNotificationsChanged() {
  loadUnread();
}

onMounted(() => {
  loadUnread();
  unreadTimer = window.setInterval(loadUnread, 30000);
  window.addEventListener('yy:notifications-changed', onNotificationsChanged);
});

onUnmounted(() => {
  window.clearInterval(unreadTimer);
  window.removeEventListener('yy:notifications-changed', onNotificationsChanged);
});
const drawer = ref(false);

const isHome = computed(() => route.path === '/');
const isMine = computed(
  () => route.path.startsWith('/my/') || route.path === '/settings' || route.path.startsWith('/playlist/')
);

function onMineCommand(path) {
  router.push(path);
}

function onMenuSelect(path) {
  drawer.value = false;
  router.push(path);
}

async function onCommand(command) {
  if (command === 'logout') {
    try {
      await ElMessageBox.confirm('确定要退出登录吗？', '退出登录', {
        confirmButtonText: '退出',
        cancelButtonText: '取消',
        type: 'warning',
      });
      auth.logout();
      router.push('/login');
    } catch {
      /* 用户取消 */
    }
    return;
  }
  router.push(command);
}
</script>

<style scoped>
.app-header {
  position: sticky;
  top: 0;
  z-index: 60;
  height: 60px;
  background: rgba(15, 18, 34, 0.78);
  border-bottom: 1px solid var(--yy-line);
  backdrop-filter: blur(16px);
}

.header-inner {
  max-width: 1200px;
  height: 100%;
  margin: 0 auto;
  padding: 0 24px;
  display: flex;
  align-items: center;
  gap: 26px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 9px;
  text-decoration: none;
  flex-shrink: 0;
}

.brand-mark {
  width: 30px;
  height: 30px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  color: #fff;
  background: linear-gradient(135deg, #8d80ee, #5b4bd6);
  box-shadow: 0 6px 16px rgba(108, 92, 231, 0.35);
}

.brand-name {
  font-size: 16px;
  font-weight: 600;
  letter-spacing: 0.6px;
  color: var(--yy-text);
}

.main-nav {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1;
}

.nav-link {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 7px 12px;
  border-radius: 999px;
  font-size: 14px;
  color: var(--yy-text-2);
  text-decoration: none;
  cursor: pointer;
  transition: color 0.18s ease, background 0.18s ease;
  outline: none;
}

.nav-link:hover {
  color: var(--yy-text);
  background: rgba(255, 255, 255, 0.05);
}

.nav-link.active {
  color: #fff;
  background: var(--yy-primary-soft);
}

.caret {
  font-size: 11px;
  opacity: 0.7;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
}

.quick-publish {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 500;
  color: #fff;
  text-decoration: none;
  background: linear-gradient(135deg, #7c6cf0, #5b4bd6);
  box-shadow: 0 6px 16px rgba(108, 92, 231, 0.3);
}

.user-chip {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 10px 4px 4px;
  border-radius: 999px;
  border: 1px solid var(--yy-line-strong);
  cursor: pointer;
  outline: none;
  color: var(--yy-text-2);
}

.user-chip:hover {
  border-color: var(--yy-primary);
  background: rgba(255, 255, 255, 0.04);
}

.user-name {
  font-size: 13px;
  max-width: 100px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.menu-trigger {
  display: none;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  border: 1px solid var(--yy-line-strong);
  background: transparent;
  color: var(--yy-text);
  cursor: pointer;
  place-items: center;
}

@media (max-width: 900px) {
  .main-nav {
    display: none;
  }
  .menu-trigger {
    display: grid;
  }
  .quick-publish span {
    display: none;
  }
  .quick-publish {
    padding: 8px;
  }
}

@media (max-width: 560px) {
  .header-inner {
    padding: 0 14px;
    gap: 12px;
  }
  .user-name {
    display: none;
  }
  .brand-name {
    display: none;
  }
}
.quiz-nav {
  opacity: 0.72;
  font-size: 13px;
}

.quiz-nav.active {
  opacity: 1;
}

.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 11px;
  color: var(--yy-text-2);
  transition: all 0.18s ease;
}

.icon-btn:hover {
  color: var(--yy-text);
  background: rgba(255, 255, 255, 0.06);
}
</style>
