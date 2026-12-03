<template>
  <el-config-provider :locale="zhCn">
    <router-view />
    <MaintenanceOverlay v-if="showMaintenance" />
  </el-config-provider>
</template>

<script setup>
import { computed, onMounted, onUnmounted } from 'vue';
import { useRoute } from 'vue-router';
import zhCn from 'element-plus/es/locale/lang/zh-cn';
import MaintenanceOverlay from '@/components/MaintenanceOverlay.vue';
import { useAuthStore } from '@/store/auth';
import { useSiteStore } from '@/store/site';

const auth = useAuthStore();
const site = useSiteStore();
const route = useRoute();

// 维护时仍允许进入登录页，方便管理员登录后恢复站点
const showMaintenance = computed(
  () => site.maintenance && !auth.isAdmin && route.path !== '/login'
);

let timer = null;
let maintenanceTimer = null;

function onFocusIn(event) {
  if (window.innerWidth > 768) return;
  const el = event.target;
  if (!el || !el.matches?.('input, textarea')) return;
  window.setTimeout(() => {
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, 300);
}

function onMaintenance() {
  site.show();
  window.clearTimeout(maintenanceTimer);
  maintenanceTimer = window.setTimeout(() => site.check(), 800);
}

onMounted(() => {
  site.check();
  document.addEventListener('focusin', onFocusIn);
  window.addEventListener('yy:maintenance', onMaintenance);
  timer = window.setInterval(() => {
    if (site.maintenance) site.check();
  }, 30000);
});

onUnmounted(() => {
  document.removeEventListener('focusin', onFocusIn);
  window.removeEventListener('yy:maintenance', onMaintenance);
  window.clearInterval(timer);
  window.clearTimeout(maintenanceTimer);
});
</script>
