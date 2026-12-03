<template>
  <div class="page-wrap">
    <div class="page-heading">
      <div>
        <h1>兴趣社群</h1>
        <p>按音乐风格聚在一起，慢慢长成小圈子。</p>
      </div>
      <router-link to="/community/create"><el-button type="primary" round>创建社群</el-button></router-link>
    </div>

    <div class="community-toolbar">
      <el-radio-group v-model="tab" @change="load">
        <el-radio-button value="square">社群广场</el-radio-button>
        <el-radio-button value="mine">我的社群</el-radio-button>
      </el-radio-group>
      <el-input
        v-if="tab === 'square'"
        v-model="keyword"
        placeholder="搜索社群名称或社群号"
        clearable
        class="search"
        @keyup.enter="load"
        @clear="load"
      >
        <template #append><el-button @click="load">搜索</el-button></template>
      </el-input>
    </div>

    <div v-if="loading" class="section-card">正在加载社群…</div>
    <div v-else-if="!list.length" class="section-card empty-card">
      {{ tab === 'mine' ? '还没有加入社群，去广场逛逛吧' : '还没有公开社群，创建第一个吧' }}
    </div>
    <div v-else class="community-grid">
      <router-link
        v-for="item in list"
        :key="item.communityId"
        :to="`/community/${item.communityId}`"
        class="community-card"
        :class="{ 'is-inactive': item.inactive }"
      >
        <div class="cover" :style="item.coverUrl ? { backgroundImage: `url(${item.coverUrl})` } : {}">
          <span v-if="!item.coverUrl">{{ item.name.slice(0, 1) }}</span>
          <em v-if="!item.isPublic">私密</em>
          <em v-else-if="item.inactive" class="inactive">低活跃</em>
        </div>
        <div class="card-body">
          <h3>{{ item.name }}</h3>
          <p>{{ item.description || '这个社群还没有写简介' }}</p>
          <div class="card-meta">
            <span>#{{ item.communityNo }}</span>
            <span>{{ item.memberCount }} 位成员</span>
            <span v-if="item.lastPostAt">最近 {{ formatDate(item.lastPostAt) }}</span>
            <span v-else>{{ joinLabel(item.joinMode) }}</span>
          </div>
        </div>
      </router-link>
    </div>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import { getCommunities, getMyCommunities } from '@/api/community';
import { formatDate } from '@/utils/format';

const tab = ref('square');
const keyword = ref('');
const list = ref([]);
const loading = ref(true);

function joinLabel(mode) {
  return { 1: '自由加入', 2: '密码加入', 3: '申请加入' }[mode] || '';
}

async function load() {
  loading.value = true;
  try {
    if (tab.value === 'mine') {
      const data = await getMyCommunities();
      list.value = data.list;
    } else {
      const data = await getCommunities({ page: 1, pageSize: 50, keyword: keyword.value.trim() });
      list.value = data.list;
    }
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.community-toolbar {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 18px;
}

.search {
  width: 320px;
  max-width: 100%;
}

.community-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 16px;
}

.community-card {
  border-radius: 16px;
  overflow: hidden;
  background: var(--yy-bg-soft);
  border: 1px solid var(--yy-line);
  color: var(--yy-text);
  transition: transform 0.2s ease, border-color 0.2s ease;
}

.community-card:hover {
  transform: translateY(-3px);
  border-color: var(--yy-line-strong);
}

.cover {
  position: relative;
  height: 112px;
  background: linear-gradient(135deg, #2c2752, #1a1830);
  background-size: cover;
  background-position: center;
  display: grid;
  place-items: center;
  font-size: 30px;
  color: rgba(255, 255, 255, 0.55);
}

.cover em {
  position: absolute;
  top: 9px;
  right: 9px;
  padding: 2px 7px;
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.4);
  font-size: 10px;
  font-style: normal;
}

.card-body {
  padding: 13px 15px 15px;
}

.card-body h3 {
  margin: 0 0 5px;
  font-size: 15px;
}

.card-body p {
  margin: 0 0 10px;
  font-size: 12px;
  color: var(--yy-text-3);
  min-height: 34px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.card-meta {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  font-size: 11px;
  color: var(--yy-text-3);
}
.cover .inactive {
  background: rgba(144, 147, 153, 0.9);
}

.community-card.is-inactive {
  opacity: 0.68;
  filter: saturate(0.7);
}
</style>
