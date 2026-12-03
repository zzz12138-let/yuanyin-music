<template>
  <div class="page-wrap">
    <div class="page-heading">
      <div>
        <h1>联合创作</h1>
        <p>找搭档、找编曲、找声音，让一首 Demo 有机会完整。</p>
      </div>
      <router-link to="/recruit/publish"><el-button type="primary" round>发布招募</el-button></router-link>
    </div>

    <div class="recruit-toolbar">
      <el-radio-group v-model="tab" @change="load">
        <el-radio-button value="all">全部招募</el-radio-button>
        <el-radio-button value="mine">我的招募</el-radio-button>
      </el-radio-group>
      <div class="filters">
        <el-select v-if="tab === 'all'" v-model="status" placeholder="全部状态" clearable @change="load">
          <el-option label="招募中" :value="1" />
          <el-option label="已招满" :value="2" />
          <el-option label="已完结" :value="3" />
        </el-select>
        <el-input v-model="keyword" placeholder="搜索标题、内容或标签" clearable @keyup.enter="load" @clear="load" />
        <el-button @click="load">搜索</el-button>
      </div>
    </div>

    <div v-if="loading" class="section-card">正在加载招募…</div>
    <div v-else-if="!list.length" class="section-card empty-card">暂时没有招募，发一条试试吧</div>
    <div v-else class="recruit-grid">
      <router-link v-for="item in list" :key="item.recruitId" :to="`/recruit/${item.recruitId}`" class="recruit-card">
        <div class="card-top">
          <span class="status" :class="`s${item.status}`">{{ statusLabel(item.status) }}</span>
          <span v-if="item.stale" class="stale">招募可能已结束</span>
        </div>
        <h3>{{ item.title }}</h3>
        <p>{{ item.content }}</p>
        <div v-if="item.tags?.length" class="tags">
          <span v-for="tag in item.tags" :key="tag">{{ tag }}</span>
        </div>
        <div class="card-foot">
          <span>{{ item.author.nickname }}</span>
          <small>{{ formatDateTime(item.createdAt) }}</small>
        </div>
      </router-link>
    </div>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import { getMyRecruits, getRecruits } from '@/api/recruit';
import { formatDateTime } from '@/utils/format';

const tab = ref('all');
const status = ref(null);
const keyword = ref('');
const list = ref([]);
const loading = ref(true);

function statusLabel(value) {
  return { 1: '招募中', 2: '已招满', 3: '已完结' }[value] || '';
}

async function load() {
  loading.value = true;
  try {
    if (tab.value === 'mine') {
      const data = await getMyRecruits();
      list.value = data.list;
    } else {
      const data = await getRecruits({
        page: 1,
        pageSize: 50,
        keyword: keyword.value.trim(),
        status: status.value || undefined,
      });
      list.value = data.list;
    }
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.recruit-toolbar {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 18px;
}

.filters {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.filters .el-input {
  width: 240px;
}

.recruit-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 14px;
}

.recruit-card {
  padding: 16px 18px;
  border-radius: 15px;
  background: var(--yy-bg-soft);
  border: 1px solid var(--yy-line);
  color: var(--yy-text);
}

.recruit-card:hover {
  border-color: var(--yy-line-strong);
}

.card-top {
  display: flex;
  gap: 8px;
  align-items: center;
}

.status {
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 10px;
  background: rgba(255, 255, 255, 0.07);
}

.status.s1 {
  background: rgba(89, 214, 166, 0.16);
  color: #7fe3b8;
}

.status.s2 {
  background: rgba(255, 196, 92, 0.16);
  color: #ffd08a;
}

.status.s3 {
  background: rgba(160, 160, 180, 0.16);
  color: #b6b6c8;
}

.stale {
  font-size: 10px;
  color: var(--yy-text-3);
}

.recruit-card h3 {
  margin: 10px 0 6px;
  font-size: 16px;
}

.recruit-card > p {
  margin: 0;
  color: var(--yy-text-3);
  font-size: 12px;
  line-height: 1.7;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  min-height: 60px;
}

.tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin: 10px 0;
}

.tags span {
  font-size: 10px;
  padding: 2px 7px;
  border-radius: 5px;
  background: rgba(167, 139, 250, 0.12);
  color: #b7a5ff;
}

.card-foot {
  display: flex;
  justify-content: space-between;
  color: var(--yy-text-3);
  font-size: 11px;
}
</style>
