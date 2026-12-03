<template>
  <div class="page-wrap">
    <div class="page-heading">
      <div>
        <h1>关注动态</h1>
        <p>只按时间排列，看看关注的创作者最近写了什么。</p>
      </div>
      <router-link to="/" class="muted-link">去发现更多同好</router-link>
    </div>

    <div v-if="loading" class="section-card"><LoadingNotes /></div>
    <div v-else-if="!list.length" class="section-card empty-card">
      <EmptyState title="还没有关注动态" description="去发现页听听作品，关注喜欢的创作者吧" />
    </div>
    <div v-else class="demo-grid">
      <DemoCard v-for="demo in list" :key="demo.demoId" :demo="demo" />
    </div>

    <div v-if="list.length < total" class="load-more">
      <el-button link @click="loadMore">加载更多</el-button>
    </div>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import DemoCard from '@/components/DemoCard.vue';
import LoadingNotes from '@/components/LoadingNotes.vue';
import EmptyState from '@/components/EmptyState.vue';
import { getFeed } from '@/api/social';

const list = ref([]);
const total = ref(0);
const page = ref(1);
const pageSize = 12;
const loading = ref(true);

async function load(reset = true) {
  loading.value = reset;
  try {
    const data = await getFeed({ page: page.value, pageSize });
    list.value = reset ? data.list : [...list.value, ...data.list];
    total.value = data.total;
  } finally {
    loading.value = false;
  }
}

function loadMore() {
  page.value += 1;
  load(false);
}

onMounted(() => load(true));
</script>

<style scoped>
.load-more {
  text-align: center;
  padding: 24px 0;
}
</style>
