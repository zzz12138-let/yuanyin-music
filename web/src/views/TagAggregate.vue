<template>
  <div>
    <div class="page-heading"><div><h2>#{{ tag }}</h2><p>把做这类音乐的人、作品、社群和招募放在一起。</p></div></div>
    <div v-if="loading" class="section-card"><el-skeleton :rows="5" animated /></div>
    <EmptyState v-else-if="!eligible" icon="Search" title="这个标签的作品还不够多" description="先去发现页看看相关作品吧">
      <el-button type="primary" round @click="$router.push({ path: '/', query: { tag } })">查看作品搜索</el-button>
    </EmptyState>
    <template v-else>
      <el-tabs v-model="type" class="section-card" @tab-change="load">
        <el-tab-pane label="作品" name="demo" />
        <el-tab-pane label="创作者" name="creator" />
        <el-tab-pane label="社群" name="group" />
        <el-tab-pane label="招募" name="recruit" />
      </el-tabs>
      <div v-if="!list.length" class="section-card"><EmptyState :title="emptyText" description="换个分区，或者去发布相关内容" /></div>
      <div v-else class="aggregate-grid">
        <template v-if="type === 'demo'">
          <DemoCard v-for="item in list" :key="item.demoId" :demo="item" @play="play" />
        </template>
        <template v-else-if="type === 'creator'">
          <router-link v-for="item in list" :key="item.userId" :to="`/creator/${item.userId}`" class="creator-card section-card">
            <el-avatar :size="44" :src="fileUrl(item.avatar)" alt="用户头像" /><div><strong>{{ item.nickname }}</strong><p>{{ item.bio || '还没有写下简介' }}</p><small>{{ item.demoCount }} 首相关作品</small></div>
          </router-link>
        </template>
        <template v-else-if="type === 'group'">
          <router-link v-for="item in list" :key="item.communityId" :to="`/community/${item.communityId}`" class="creator-card section-card">
            <el-avatar :size="44" :src="fileUrl(item.coverUrl)" alt="社群封面" /><div><strong>{{ item.name }}</strong><p>{{ item.description || '还没有简介' }}</p><small>{{ item.memberCount }} 位成员</small></div>
          </router-link>
        </template>
        <template v-else>
          <router-link v-for="item in list" :key="item.recruitId" :to="`/recruit/${item.recruitId}`" class="creator-card section-card">
            <div><strong>{{ item.title }}</strong><p>{{ item.summary }}</p><small>{{ item.author?.nickname }} · {{ formatDateTime(item.createdAt) }}</small></div>
          </router-link>
        </template>
      </div>
    </template>
  </div>
</template>
<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { getTagAggregate } from '@/api/v025';
import { usePlayerStore } from '@/store/player';
import { fileUrl } from '@/utils/media';
import { formatDateTime } from '@/utils/format';
import DemoCard from '@/components/DemoCard.vue';
import EmptyState from '@/components/EmptyState.vue';
const route = useRoute(); const player = usePlayerStore();
const tag = computed(() => String(route.params.name || '').toLowerCase());
const type = ref(route.query.type || 'demo'); const list = ref([]); const eligible = ref(true); const loading = ref(true);
const emptyText = computed(() => ({ demo: '这个标签下还没有作品', creator: '还没有创作者', group: '这个标签下还没有社群', recruit: '还没有相关招募' }[type.value]));
async function load() { loading.value = true; try { const data = await getTagAggregate(tag.value, { type: type.value, page: 1, size: 12 }); eligible.value = data.eligible; list.value = data.list; } catch { list.value = []; } finally { loading.value = false; } }
function play(item) { player.playDemo(item); }
onMounted(load);
watch(() => route.params.name, load);
</script>
<style scoped>
.aggregate-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.creator-card { display: flex; align-items: center; gap: 12px; color: inherit; text-decoration: none; }
.creator-card div { min-width: 0; } .creator-card strong, .creator-card p, .creator-card small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.creator-card p { margin: 5px 0; color: #7b8190; font-size: 12px; } .creator-card small { color: #9298a8; font-size: 10px; }
@media (max-width: 767px) { .aggregate-grid { grid-template-columns: 1fr; } }
</style>
