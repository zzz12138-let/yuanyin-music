<template>
  <div>
    <router-link v-if="challenge" :to="`/challenges/${challenge.id}`" class="challenge-strip">
      <span>主题挑战 · 进行中</span>
      <strong>{{ challenge.title }}</strong>
      <small>去看看同题作品 →</small>
    </router-link>

    <div class="page-heading">
      <div>
        <h2>发现音乐</h2>
        <p>按发布时间倒序，不掺算法推荐，让每一首 Demo 都有公平的曝光。</p>
      </div>
      <span class="feed-hint">共 {{ total }} 首作品</span>
    </div>

    <div class="feed-tabs">
      <button type="button" class="feed-tab" :class="{ active: feed === 'all' }" @click="changeFeed('all')">全部</button>
      <button type="button" class="feed-tab" :class="{ active: feed === 'featured' }" @click="changeFeed('featured')">精选</button>
    </div>

    <div class="discover-toolbar">
      <div class="search-wrap">
        <el-input
          v-model="keyword"
          class="search-input"
          placeholder="搜索作品标题…"
          clearable
          @keyup.enter="search"
          @clear="search"
          @focus="showHistory = true"
          @blur="hideHistory"
        >
          <template #prefix><el-icon><Search /></el-icon></template>
          <template #append>
            <el-button @click="search">搜索</el-button>
          </template>
        </el-input>

        <div v-if="showHistory && history.length" class="search-history" @mousedown.prevent>
          <div class="history-head">
            <span>最近搜索</span>
            <button type="button" @click="clearHistory">清空</button>
          </div>
          <button
            v-for="item in history"
            :key="item"
            type="button"
            class="history-item"
            @click="applyHistory(item)"
          >
            {{ item }}
          </button>
        </div>
      </div>

      <div class="filter-pills">
        <button
          v-for="item in CATEGORIES"
          :key="item.value"
          type="button"
          class="filter-pill"
          :class="{ active: category === item.value }"
          @click="changeCategory(item.value)"
        >
          {{ item.label }}
        </button>
      </div>
    </div>

    <div v-if="activeTag" class="tag-filter">
      <span>正在浏览标签</span>
      <button type="button" class="tag-chip" @click="clearTag">
        # {{ activeTag }}
        <el-icon><Close /></el-icon>
      </button>
    </div>

    <div v-if="loading" class="section-card">
      <LoadingNotes />
    </div>

    <ErrorState v-else-if="loadError" @retry="load" />

    <template v-else>
      <div v-if="list.length" class="demo-grid">
        <DemoCard v-for="demo in list" :key="demo.demoId" :demo="demo" @play="play" />
      </div>

      <EmptyState
        v-else
        icon="Headset"
        :title="activeTag ? `暂时没有 #${activeTag} 的作品` : appliedKeyword ? '没有找到相关作品，换个关键词试试吧' : '还没有找到同频的声音'"
        description="换个关键词或分类看看，也可以把你的第一首 Demo 发上来"
      >
        <el-button type="primary" round @click="$router.push('/publish')">发布我的 Demo</el-button>
      </EmptyState>

      <div v-if="total > pageSize" class="pagination-bar">
        <el-pagination
          layout="prev, pager, next"
          :total="total"
          :page-size="pageSize"
          :current-page="page"
          background
          @current-change="onPageChange"
        />
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import DemoCard from '@/components/DemoCard.vue';
import EmptyState from '@/components/EmptyState.vue';
import LoadingNotes from '@/components/LoadingNotes.vue';
import ErrorState from '@/components/ErrorState.vue';
import { listDemos } from '@/api/demo';
import { listChallenges } from '@/api/v025';
import { usePlayerStore } from '@/store/player';
import { CATEGORIES } from '@/utils/constants';

const route = useRoute();
const router = useRouter();
const player = usePlayerStore();
const challenge = ref(null);
async function loadChallenge() { try { const data = await listChallenges(); challenge.value = data.current; } catch { challenge.value = null; } }
onMounted(loadChallenge);

const list = ref([]);
const loading = ref(true);
const loadError = ref(false);
const total = ref(0);
const page = ref(1);
const pageSize = 10;
const category = ref(0);
const keyword = ref('');
const appliedKeyword = ref('');
const HISTORY_KEY = 'yuanyin_search_history';
const history = ref(readHistory());
const showHistory = ref(false);
const activeTag = computed(() => (typeof route.query.tag === 'string' ? route.query.tag : ''));
const feed = ref(route.query.feed === 'featured' ? 'featured' : 'all');

async function load() {
  loading.value = true;
  loadError.value = false;
  try {
    const data = await listDemos({
      category: category.value || undefined,
      keyword: appliedKeyword.value || undefined,
      tag: activeTag.value || undefined,
      featured: feed.value === 'featured' ? 1 : undefined,
      page: page.value,
      pageSize,
    });
    list.value = data.list;
    total.value = data.total;
  } catch {
    list.value = [];
    loadError.value = true;
  } finally {
    loading.value = false;
  }
}

function changeFeed(value) {
  feed.value = value;
  page.value = 1;
  load();
}

function readHistory() {
  try {
    const value = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    return Array.isArray(value) ? value.slice(0, 8) : [];
  } catch {
    return [];
  }
}

function remember(keywordValue) {
  if (!keywordValue) return;
  history.value = [keywordValue, ...history.value.filter((item) => item !== keywordValue)].slice(0, 8);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history.value));
}

function search() {
  appliedKeyword.value = keyword.value.trim();
  remember(appliedKeyword.value);
  showHistory.value = false;
  page.value = 1;
  load();
}

function applyHistory(item) {
  keyword.value = item;
  showHistory.value = false;
  search();
}

function hideHistory() {
  window.setTimeout(() => {
    showHistory.value = false;
  }, 150);
}

function clearHistory() {
  history.value = [];
  localStorage.removeItem(HISTORY_KEY);
}

function changeCategory(value) {
  if (category.value === value) return;
  category.value = value;
  page.value = 1;
  load();
}

function clearTag() {
  router.push({ path: '/', query: {} });
}

function onPageChange(value) {
  page.value = value;
  load();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function play(demo) {
  player.playDemo(demo);
  ElMessage.success(`已加入播放队列：${demo.title}`);
}

watch(
  () => route.query.tag,
  () => {
    page.value = 1;
    load();
  }
);

onMounted(load);
</script>

<style scoped>
.challenge-strip { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; padding: 12px 16px; border-radius: 12px; background: linear-gradient(100deg, #242139, #4d4783); color: #fff; text-decoration: none; font-size: 12px; }
.challenge-strip span { color: #b8afff; } .challenge-strip strong { flex: 1; font-weight: 500; } .challenge-strip small { opacity: .7; }
@media (max-width: 640px) { .challenge-strip { flex-wrap: wrap; } .challenge-strip strong { width: 100%; } }
.feed-tabs {
  display: flex;
  gap: 18px;
  margin: -4px 0 14px;
  border-bottom: 1px solid var(--yy-line);
}

.feed-tab {
  position: relative;
  padding: 0 0 10px;
  border: 0;
  background: transparent;
  color: var(--yy-ink-3);
  font-size: 14px;
  cursor: pointer;
}

.feed-tab.active {
  color: var(--yy-ink);
  font-weight: 600;
}

.feed-tab.active::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 2px;
  border-radius: 2px;
  background: #6c5ce7;
}

.feed-hint {
  font-size: 12.5px;
  color: var(--yy-text-3);
}

.discover-toolbar {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}

.search-wrap {
  position: relative;
  width: 320px;
  max-width: 100%;
}

.search-wrap .search-input {
  width: 100%;
}

.search-history {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  right: 0;
  z-index: 20;
  padding: 10px;
  border-radius: 14px;
  background: #1f1d30;
  border: 1px solid var(--yy-line);
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.35);
}

.history-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 2px 6px 8px;
  font-size: 12px;
  color: var(--yy-text-3);
}

.history-head button {
  border: none;
  background: transparent;
  color: var(--yy-text-3);
  font-size: 12px;
  cursor: pointer;
}

.history-head button:hover {
  color: var(--el-color-primary);
}

.history-item {
  display: block;
  width: 100%;
  padding: 8px 10px;
  border: none;
  border-radius: 9px;
  background: transparent;
  color: var(--yy-text-2);
  text-align: left;
  font-size: 13px;
  cursor: pointer;
}

.history-item:hover {
  background: rgba(255, 255, 255, 0.06);
  color: var(--yy-text);
}

.search-input :deep(.el-input__wrapper) {
  background: rgba(255, 255, 255, 0.06);
  box-shadow: none;
  border: 1px solid var(--yy-line);
}

.search-input :deep(.el-input__inner) {
  color: var(--yy-text);
}

.search-input :deep(.el-input__inner::placeholder) {
  color: var(--yy-text-3);
}

.search-input :deep(.el-input-group__append) {
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid var(--yy-line);
  box-shadow: none;
}

.search-input :deep(.el-input-group__append .el-button) {
  color: var(--yy-text-2);
}

.filter-pills {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.filter-pill {
  padding: 8px 16px;
  border-radius: 999px;
  border: 1px solid var(--yy-line);
  background: transparent;
  color: var(--yy-text-2);
  font-size: 13px;
  cursor: pointer;
  transition: all 0.18s ease;
}

.filter-pill:hover {
  border-color: var(--yy-line-strong);
  color: var(--yy-text);
}

.filter-pill.active {
  background: var(--yy-primary);
  border-color: var(--yy-primary);
  color: #fff;
  box-shadow: 0 6px 16px rgba(108, 92, 231, 0.3);
}

.tag-filter {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 18px;
  font-size: 12.5px;
  color: var(--yy-text-3);
}

.tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid rgba(108, 92, 231, 0.5);
  background: var(--yy-primary-soft);
  color: #cfc8ff;
  font-size: 12px;
  cursor: pointer;
}

@media (max-width: 767px) {
  .search-input {
    width: 100%;
  }
}
</style>
