import { createRouter, createWebHistory } from 'vue-router';
import { ElMessage } from 'element-plus';
import { useAuthStore } from '@/store/auth';

const MainLayout = () => import('@/layouts/MainLayout.vue');

const routes = [
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/Login.vue'),
    meta: { public: true, title: '登录' },
  },
  {
    path: '/register',
    name: 'register',
    component: () => import('@/views/Register.vue'),
    meta: { public: true, title: '注册' },
  },
  {
    path: '/forgot-password',
    name: 'forgot-password',
    component: () => import('@/views/ForgotPassword.vue'),
    meta: { public: true, title: '找回密码' },
  },
  {
    path: '/appeal',
    name: 'appeal',
    component: () => import('@/views/Appeal.vue'),
    meta: { public: true, title: '账号申诉' },
  },
  {
    path: '/',
    component: MainLayout,
    children: [
      { path: '', name: 'home', component: () => import('@/views/Home.vue'), meta: { title: '发现音乐' } },
      { path: 'demo/:id', name: 'demo-detail', component: () => import('@/views/DemoDetail.vue'), meta: { title: '作品详情' } },
      { path: 'publish', name: 'publish', component: () => import('@/views/Publish.vue'), meta: { title: '发布作品' } },
      { path: 'demo/:id/edit', name: 'demo-edit', component: () => import('@/views/DemoEdit.vue'), meta: { title: '编辑作品' } },
      { path: 'creator/:id', name: 'creator-profile', component: () => import('@/views/CreatorProfile.vue'), meta: { title: '创作者主页' } },
      { path: 'creator/:id/following', name: 'follow-list', component: () => import('@/views/FollowList.vue'), meta: { title: '关注列表' } },
      { path: 'creator/:id/followers', name: 'follower-list', component: () => import('@/views/FollowList.vue'), meta: { title: '粉丝列表' } },
      { path: 'my/demos', name: 'my-demos', component: () => import('@/views/MyDemos.vue'), meta: { title: '我的作品' } },
      { path: 'my/recycle', name: 'recycle', component: () => import('@/views/RecycleBin.vue'), meta: { title: '作品回收站' } },
      { path: 'my/collects', name: 'my-collects', component: () => import('@/views/MyCollects.vue'), meta: { title: '我的收藏' } },
      { path: 'my/reports', name: 'my-reports', component: () => import('@/views/MyReports.vue'), meta: { title: '我的举报' } },
      { path: 'my/playlists', name: 'my-playlists', component: () => import('@/views/MyPlaylists.vue'), meta: { title: '我的歌单' } },
      { path: 'my/collections', name: 'my-collections', component: () => import('@/views/Collections.vue'), meta: { title: '我的合集' } },
      { path: 'collections/:id', name: 'collection-detail', component: () => import('@/views/CollectionDetail.vue'), meta: { title: '合集详情' } },
      { path: 'collection/share/:key', name: 'collection-shared', component: () => import('@/views/CollectionDetail.vue'), meta: { title: '合集分享' } },
      { path: 'playlist/:id', name: 'playlist-detail', component: () => import('@/views/PlaylistDetail.vue'), meta: { title: '歌单详情' } },
      { path: 'share/:key', name: 'shared-demo', component: () => import('@/views/SharedDemo.vue'), meta: { title: '作品分享' } },
      { path: 'settings', name: 'settings', component: () => import('@/views/Settings.vue'), meta: { title: '个人设置' } },
      { path: 'quiz', name: 'quiz', component: () => import('@/views/Quiz.vue'), meta: { title: '听歌识创作者' } },
      { path: 'toolbox', name: 'toolbox', component: () => import('@/views/Toolbox.vue'), meta: { title: '创作工具箱' } },
      { path: 'challenges', name: 'challenges', component: () => import('@/views/Challenges.vue'), meta: { title: '主题挑战' } },
      { path: 'challenges/:id', name: 'challenge-detail', component: () => import('@/views/ChallengeDetail.vue'), meta: { title: '主题挑战' } },
      { path: 'relays', name: 'relays', component: () => import('@/views/Relays.vue'), meta: { title: '共创接力' } },
      { path: 'relays/:id', name: 'relay-detail', component: () => import('@/views/RelayDetail.vue'), meta: { title: '共创接力' } },
      { path: 'tag/:name', name: 'tag-aggregate', component: () => import('@/views/TagAggregate.vue'), meta: { title: '标签聚合' } },
      { path: 'feed', name: 'feed', component: () => import('@/views/Feed.vue'), meta: { title: '关注动态' } },
      { path: 'messages', name: 'messages', component: () => import('@/views/Messages.vue'), meta: { title: '私信' } },
      { path: 'notifications', name: 'notifications', component: () => import('@/views/Notifications.vue'), meta: { title: '消息中心' } },
      { path: 'communities', name: 'communities', component: () => import('@/views/Communities.vue'), meta: { title: '兴趣社群' } },
      { path: 'community/create', name: 'community-create', component: () => import('@/views/CommunityForm.vue'), meta: { title: '创建社群' } },
      { path: 'community/post/:postId', name: 'community-post', component: () => import('@/views/CommunityPostDetail.vue'), meta: { title: '社群帖子' } },
      { path: 'community/:id/manage', name: 'community-manage', component: () => import('@/views/CommunityManage.vue'), meta: { title: '管理社群' } },
      { path: 'community/:id/edit', name: 'community-edit', component: () => import('@/views/CommunityForm.vue'), meta: { title: '编辑社群' } },
      { path: 'community/:id', name: 'community-detail', component: () => import('@/views/CommunityDetail.vue'), meta: { title: '社群详情' } },
      { path: 'recruits', name: 'recruits', component: () => import('@/views/Recruit.vue'), meta: { title: '联合创作' } },
      { path: 'recruit/publish', name: 'recruit-publish', component: () => import('@/views/RecruitForm.vue'), meta: { title: '发布招募' } },
      { path: 'recruit/:id/edit', name: 'recruit-edit', component: () => import('@/views/RecruitForm.vue'), meta: { title: '编辑招募' } },
      { path: 'recruit/:id', name: 'recruit-detail', component: () => import('@/views/RecruitDetail.vue'), meta: { title: '招募详情' } },
      { path: 'rules', name: 'rules', component: () => import('@/views/Rules.vue'), meta: { title: '社区规则' } },
      { path: 'admin/challenges', name: 'admin-challenges', component: () => import('@/views/admin/AdminChallenges.vue'), meta: { title: '主题挑战管理', admin: true } },
      { path: 'admin/dashboard', name: 'admin-dashboard', component: () => import('@/views/admin/AdminDashboard.vue'), meta: { title: '治理看板', admin: true } },
      { path: 'admin/penalties', name: 'admin-penalties', component: () => import('@/views/admin/AdminPenalties.vue'), meta: { title: '处罚与申诉', admin: true } },
      {
        path: 'admin/users',
        name: 'admin-users',
        component: () => import('@/views/admin/AdminUsers.vue'),
        meta: { title: '用户管理', admin: true },
      },
      {
        path: 'admin/demos',
        name: 'admin-demos',
        component: () => import('@/views/admin/AdminDemos.vue'),
        meta: { title: '作品管理', admin: true },
      },
      {
        path: 'admin/reports',
        name: 'admin-reports',
        component: () => import('@/views/admin/AdminReports.vue'),
        meta: { title: '举报处理', admin: true },
      },
      {
        path: 'admin/settings',
        name: 'admin-settings',
        component: () => import('@/views/admin/AdminSettings.vue'),
        meta: { title: '系统开关', admin: true },
      },
      {
        path: 'admin/contents',
        name: 'admin-contents',
        component: () => import('@/views/admin/AdminContents.vue'),
        meta: { title: '内容管理', admin: true },
      },
      {
        path: 'admin/sensitive',
        name: 'admin-sensitive',
        component: () => import('@/views/admin/AdminSensitive.vue'),
        meta: { title: '敏感词记录', admin: true },
      },
      {
        path: 'admin/logs',
        name: 'admin-logs',
        component: () => import('@/views/admin/AdminLogs.vue'),
        meta: { title: '操作日志', admin: true },
      },
      { path: 'admin/ai', name: 'admin-ai', component: () => import('@/views/admin/AdminAi.vue'), meta: { title: '大模型助手', admin: true } },
      { path: '403', name: 'forbidden', component: () => import('@/views/Forbidden.vue'), meta: { title: '无权限' } },
      { path: ':pathMatch(.*)*', name: 'not-found', component: () => import('@/views/NotFound.vue'), meta: { title: '页面不存在' } },
    ],
  },
];

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior: () => ({ top: 0 }),
});

router.beforeEach(async (to) => {
  document.title = to.meta.title ? `${to.meta.title} · 源起音乐` : '源起音乐';
  const auth = useAuthStore();

  if (to.meta.public) {
    if (auth.token && (to.name === 'login' || to.name === 'register')) return { name: 'home' };
    return true;
  }

  if (!auth.token) {
    return { name: 'login', query: { redirect: to.fullPath } };
  }

  if (!auth.user) {
    try {
      await auth.fetchMe();
    } catch {
      auth.logout();
      return { name: 'login', query: { redirect: to.fullPath } };
    }
  }

  if (to.meta.admin && !auth.user?.isAdmin) {
    ElMessage.error('你暂时没有权限访问这个内容');
    return { name: 'forbidden' };
  }

  return true;
});

export default router;
