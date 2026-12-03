<template>
  <div class="admin-nav">
    <router-link
      v-for="item in items"
      :key="item.path"
      :to="item.path"
      class="admin-tab"
      :class="{ active: route.path === item.path }"
    >
      {{ item.label }}
    </router-link>
  </div>
</template>

<script setup>
import { useRoute } from 'vue-router';

const route = useRoute();
const items = [
  { path: '/admin/dashboard', label: '治理看板' },
  { path: '/admin/users', label: '用户管理' },
  { path: '/admin/demos', label: '作品管理' },
  { path: '/admin/contents', label: '内容管理' },
  { path: '/admin/reports', label: '举报处理' },
  { path: '/admin/sensitive', label: '敏感词管理' },
  { path: '/admin/penalties', label: '处罚与申诉' },
  { path: '/admin/settings', label: '系统开关' },
  { path: '/admin/ai', label: '大模型助手' },
  { path: '/admin/logs', label: '操作日志' },
];
</script>

<style scoped>
.admin-nav {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 20px;
}

.admin-tab {
  padding: 8px 16px;
  border-radius: 999px;
  border: 1px solid var(--yy-line);
  background: rgba(255, 255, 255, 0.03);
  color: var(--yy-text-2);
  text-decoration: none;
  font-size: 13px;
  transition: all 0.18s ease;
}

.admin-tab:hover {
  color: var(--yy-text);
  border-color: var(--yy-line-strong);
}

.admin-tab.active {
  color: #fff;
  background: var(--yy-primary);
  border-color: var(--yy-primary);
  box-shadow: 0 6px 16px rgba(108, 92, 231, 0.3);
}
</style>
