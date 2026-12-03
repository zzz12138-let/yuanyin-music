<template>
  <div class="maintenance-overlay">
    <div class="maintenance-card">
      <div class="maintenance-icon">
        <el-icon><Tools /></el-icon>
      </div>
      <p class="eyebrow">MAINTENANCE</p>
      <h1>正在为下一次相遇调音</h1>
      <p class="notice">{{ site.notice || '站点正在做一次小小的维护升级，很快回来。' }}</p>
      <div class="actions">
        <el-button type="primary" round @click="reload">刷新试试</el-button>
        <el-button round @click="adminLogin">管理员登录</el-button>
      </div>
      <p class="foot">普通访客暂时无法访问，管理员登录后可进入后台恢复站点。</p>
    </div>
  </div>
</template>

<script setup>
import { useRouter } from 'vue-router';
import { useSiteStore } from '@/store/site';

const router = useRouter();
const site = useSiteStore();

function reload() {
  window.location.reload();
}

function adminLogin() {
  router.push({ path: '/login', query: { redirect: '/admin/settings' } });
}
</script>

<style scoped>
.maintenance-overlay {
  position: fixed;
  inset: 0;
  z-index: 4000;
  display: grid;
  place-items: center;
  padding: 24px;
  background: radial-gradient(circle at 20% 10%, #2b2360 0%, #171528 45%, #0e0d18 100%);
}

.maintenance-card {
  width: min(520px, 100%);
  padding: 42px 36px 30px;
  border-radius: 24px;
  background: #fff;
  text-align: center;
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.35);
}

.maintenance-icon {
  width: 62px;
  height: 62px;
  margin: 0 auto 18px;
  border-radius: 20px;
  display: grid;
  place-items: center;
  background: #f1eefc;
  color: var(--el-color-primary);
  font-size: 28px;
}

.eyebrow {
  margin: 0 0 8px;
  font-size: 11px;
  letter-spacing: 0.22em;
  color: #8b87a8;
}

h1 {
  margin: 0 0 12px;
  font-size: 23px;
  color: #1d1b2e;
}

.notice {
  margin: 0 auto 24px;
  max-width: 400px;
  color: #65627c;
  font-size: 14px;
  line-height: 1.8;
}

.actions {
  display: flex;
  justify-content: center;
  gap: 10px;
  flex-wrap: wrap;
}

.foot {
  margin: 22px 0 0;
  font-size: 12px;
  color: #9a97ad;
}

@media (max-width: 480px) {
  .maintenance-card {
    padding: 32px 22px 24px;
  }
}
</style>
