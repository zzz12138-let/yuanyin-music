<template>
  <div>
    <div class="page-heading"><div><h2>主题创作挑战</h2><p>同一题，不同答案；只按时间展示，不设投票和排名。</p></div>
      <el-button v-if="auth.isAdmin" @click="$router.push('/admin/challenges')">管理活动</el-button>
    </div>
    <div v-if="current" class="current-banner">
      <span class="live-dot">进行中</span>
      <div><h3>{{ current.title }}</h3><p>{{ current.intro }}</p></div>
      <el-button type="primary" round @click="$router.push(`/challenges/${current.id}`)">去投稿</el-button>
    </div>
    <div class="section-card">
      <div v-if="loading"><el-skeleton :rows="4" animated /></div>
      <EmptyState v-else-if="!list.length" title="还没有活动" description="等下一次主题开始，再来写下你的版本" />
      <div v-else class="challenge-list">
        <router-link v-for="item in list" :key="item.id" :to="`/challenges/${item.id}`" class="challenge-row">
          <div><strong>{{ item.title }}</strong><span class="status" :class="`s${item.status}`">{{ STATUS[item.status] }}</span></div>
          <p>{{ item.intro }}</p>
          <small>#{{ item.tag }} · {{ item.entryCount }} 份投稿 · {{ formatDateTime(item.endAt) }} 截止</small>
        </router-link>
      </div>
    </div>
  </div>
</template>
<script setup>
import { onMounted, ref } from 'vue';
import { listChallenges } from '@/api/v025';
import { useAuthStore } from '@/store/auth';
import EmptyState from '@/components/EmptyState.vue';
import { formatDateTime } from '@/utils/format';
const auth = useAuthStore();
const STATUS = { 0: '未开始', 1: '进行中', 2: '已结束', 3: '已归档' };
const list = ref([]); const current = ref(null); const loading = ref(true);
async function load() { loading.value = true; try { const data = await listChallenges(); list.value = data.list; current.value = data.current; } finally { loading.value = false; } }
onMounted(load);
</script>
<style scoped>
.current-banner { display: flex; align-items: center; gap: 18px; margin-bottom: 18px; padding: 20px 22px; border-radius: 16px; background: linear-gradient(110deg, #221f38, #363259); color: #fff; }
.current-banner > div { flex: 1; } .current-banner h3 { margin: 0 0 5px; } .current-banner p { margin: 0; opacity: .75; font-size: 12px; }
.live-dot { color: #9d94ff; font-size: 12px; } .challenge-list { display: flex; flex-direction: column; gap: 10px; }
.challenge-row { display: block; padding: 15px; border-radius: 12px; background: #fafbff; color: inherit; text-decoration: none; }
.challenge-row:hover { background: #f3f4ff; } .challenge-row p { margin: 7px 0; color: #697080; font-size: 13px; }
.challenge-row small { color: #8b91a2; } .status { margin-left: 8px; font-size: 11px; color: #8b91a2; } .status.s1 { color: #5b4bd6; }
@media (max-width: 767px) { .current-banner { align-items: flex-start; flex-direction: column; } }
</style>
