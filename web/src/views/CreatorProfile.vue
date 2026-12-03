<template>
  <div>
    <div v-if="loading" class="section-card">
      <el-skeleton :rows="6" animated />
    </div>

    <template v-else-if="user">
      <section class="creator-hero">
        <div class="hero-glow"></div>
        <el-avatar :size="86" :src="fileUrl(user.avatar)" class="hero-avatar" alt="用户头像" />
        <div class="hero-main">
          <div class="name-row">
            <h1>{{ user.nickname }}</h1>
            <span v-if="user.isDeleted" class="deleted-chip">该账号已注销</span>
            <span v-if="user.isBanned" class="banned-chip">该账号因违规已永久封禁</span>
            <span v-if="user.isAdmin" class="admin-chip">站长</span>
          </div>
          <p class="bio">{{ user.bio || '这位创作者还没有写下简介。' }}</p>
          <div v-if="user.creatorTags?.length" class="creator-tags">
            <span v-for="tag in user.creatorTags" :key="tag">{{ tag }}</span>
          </div>
          <div class="hero-stats">
            <div><strong>{{ user.createDays }}</strong><span>创作天数</span></div>
            <div><strong>{{ user.demoCount }}</strong><span>公开作品</span></div>
            <router-link :to="`/creator/${user.userId}/following`" class="stat-link"><strong>{{ followStats.followingCount }}</strong><span>关注</span></router-link>
            <router-link :to="`/creator/${user.userId}/followers`" class="stat-link"><strong>{{ followStats.followersCount }}</strong><span>粉丝</span></router-link>
            <div><strong>{{ formatDate(user.createdAt) }}</strong><span>加入时间</span></div>
          </div>
        </div>
        <div class="hero-actions">
          <el-button v-if="user.isSelf" round @click="$router.push('/settings')">编辑资料</el-button>
          <FollowButton v-if="!user.isSelf && !user.isBanned" :user-id="user.userId" />
          <el-button v-if="!user.isSelf && !user.isBanned" round @click="$router.push(`/messages?peer=${user.userId}`)">私信</el-button>
          <el-button v-if="!user.isSelf" round plain type="danger" @click="reportVisible = true">举报</el-button>
          <el-button round @click="$router.push('/')">发现更多创作者</el-button>
        </div>
      </section>

      <el-tabs v-model="tab" class="creator-tabs" @tab-change="onTabChange">
        <el-tab-pane label="动态" name="dynamics">
          <div class="list-heading">
            <h2>TA 的公开动态</h2>
            <span class="muted">作品、社群帖子与招募，按发布时间倒序</span>
          </div>
          <div v-if="dynamics.length" class="dynamic-list">
            <router-link v-for="item in dynamics" :key="`${item.type}-${item.id}`" :to="item.target" class="dynamic-card">
              <div class="dynamic-cover">
                <img v-if="item.cover" :src="fileUrl(item.cover)" :alt="item.type === 'demo' ? '作品封面' : '社群封面'" />
                <span v-else>{{ item.type === 'recruit' ? '招募' : item.title.slice(0, 1) }}</span>
              </div>
              <div class="dynamic-main">
                <span class="dynamic-type">{{ DYNAMIC_LABELS[item.type] }}</span>
                <strong>{{ item.title }}</strong>
                <p>{{ item.summary }}</p>
                <small>{{ formatDate(item.createdAt) }}</small>
              </div>
            </router-link>
          </div>
          <EmptyState v-else icon="ChatDotRound" title="还没有公开动态" description="TA 还没有公开作品、帖子或招募" />
        </el-tab-pane>

        <el-tab-pane label="作品" name="works">
      <div class="list-heading">
        <h2>TA 的作品</h2>
        <span class="muted">按发布时间倒序</span>
      </div>

      <div class="creator-filter">
        <button
          v-for="item in CATEGORIES"
          :key="item.value"
          type="button"
          class="creator-pill"
          :class="{ active: category === item.value }"
          @click="changeCategory(item.value)"
        >
          {{ item.label }}
        </button>
      </div>

      <div v-if="demos.length" class="demo-grid">
        <DemoCard v-for="demo in demos" :key="demo.demoId" :demo="demo" @play="play" />
      </div>
      <EmptyState
        v-else
        icon="Headset"
        title="还没有公开作品"
        :description="user.isSelf ? '把你的第一首 Demo 发出来吧' : '等 TA 发出第一首 Demo'"
      >
        <el-button v-if="user.isSelf" type="primary" round @click="$router.push('/publish')">去发布作品</el-button>
      </EmptyState>

      <el-dialog v-model="reportVisible" title="举报用户" width="440px">
        <el-select v-model="reportReason" placeholder="选择违规类型" style="width: 100%">
          <el-option v-for="item in REPORT_REASONS" :key="item" :label="item" :value="item" />
        </el-select>
        <el-input v-model="reportDescription" type="textarea" :rows="3" maxlength="300" show-word-limit placeholder="补充说明（选填）" style="margin-top: 14px" />
        <template #footer>
          <el-button @click="reportVisible = false">取消</el-button>
          <el-button type="primary" :loading="reporting" @click="submitReport">提交举报</el-button>
        </template>
      </el-dialog>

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
        </el-tab-pane>

        <el-tab-pane label="合集" name="collections">
          <div v-if="collections.length" class="collection-mini-grid">
            <router-link v-for="item in collections" :key="item.collectionId" :to="`/collections/${item.collectionId}`" class="collection-mini">
              <div class="mini-cover">
                <img v-if="item.coverUrl" :src="fileUrl(item.coverUrl)" alt="作品封面" />
                <span v-else>{{ item.title.slice(0, 1) }}</span>
              </div>
              <strong>{{ item.title }}</strong>
              <small>{{ item.itemCount }} 首作品 · {{ item.isPublic ? '公开' : '私密' }}</small>
            </router-link>
          </div>
          <EmptyState
            v-else
            icon="Collection"
            title="还没有公开合集"
            :description="user.isSelf ? '把同主题的作品整理成一个合集吧' : '等 TA 整理出第一个合集'"
          >
            <el-button v-if="user.isSelf" type="primary" round @click="$router.push('/my/collections')">创建第一个合集</el-button>
          </EmptyState>
        </el-tab-pane>

        <el-tab-pane v-if="site.features.GUESTBOOK" label="留言板" name="guestbook">
          <GuestbookPanel v-if="user.guestbookEnabled !== undefined" :user-id="user.userId" :nickname="user.nickname" :initial-enabled="user.guestbookEnabled" />
          <div v-else class="section-card empty-card">该功能暂时维护中</div>
        </el-tab-pane>

        <el-tab-pane label="收藏" name="collects">
          <div v-if="!user.isSelf" class="section-card empty-card">收藏仅本人可见</div>
          <div v-else-if="collects.length" class="demo-grid">
            <DemoCard v-for="demo in collects" :key="demo.demoId" :demo="demo" @play="play" />
          </div>
          <EmptyState v-else icon="Star" title="还没有收藏的作品" description="去发现页听听喜欢的 Demo 吧" />
        </el-tab-pane>
      </el-tabs>
    </template>

    <EmptyState v-else icon="User" title="没有找到这位创作者" description="用户可能不存在，或链接有误">
      <el-button type="primary" round @click="$router.push('/')">回到发现音乐</el-button>
    </EmptyState>
  </div>
</template>

<script setup>
import { onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import DemoCard from '@/components/DemoCard.vue';
import EmptyState from '@/components/EmptyState.vue';
import { getPublicUser, getPublicUserDemos, getUserDynamics } from '@/api/demo';
import { usePlayerStore } from '@/store/player';
import { useSiteStore } from '@/store/site';
import { fileUrl } from '@/utils/media';
import { formatDate } from '@/utils/format';
import { CATEGORIES } from '@/utils/constants';
import { getFollowStats } from '@/api/social';
import { listCollects } from '@/api/collect';
import { getUserCollections } from '@/api/collection';
import { createReport } from '@/api/report';
import FollowButton from '@/components/FollowButton.vue';
import GuestbookPanel from '@/components/GuestbookPanel.vue';

const route = useRoute();
const player = usePlayerStore();
const site = useSiteStore();

const user = ref(null);
const demos = ref([]);
const loading = ref(true);
const total = ref(0);
const page = ref(1);
const pageSize = 10;
const category = ref(0);
const tab = ref('works');
const collects = ref([]);
const collections = ref([]);
const dynamics = ref([]);
const followStats = ref({ followingCount: 0, followersCount: 0 });
const reportVisible = ref(false);
const reportReason = ref('');
const reportDescription = ref('');
const reporting = ref(false);
const REPORT_REASONS = ['色情低俗', '抄袭侵权', '人身攻击', '违法违规', '垃圾广告', '其他'];
const DYNAMIC_LABELS = { demo: '作品', post: '社群帖子', recruit: '联合创作' };

async function load() {
  loading.value = true;
  try {
    user.value = await getPublicUser(route.params.id);
    followStats.value = await getFollowStats(route.params.id).catch(() => ({ followingCount: 0, followersCount: 0 }));
    const data = await getPublicUserDemos(route.params.id, {
      page: page.value,
      pageSize,
      category: category.value || undefined,
    });
    demos.value = data.list;
    total.value = data.total;
  } catch {
    user.value = null;
    demos.value = [];
  } finally {
    loading.value = false;
  }
}

async function submitReport() {
  if (!reportReason.value) {
    ElMessage.warning('先选择违规类型');
    return;
  }
  reporting.value = true;
  try {
    await createReport({
      targetType: 2,
      targetId: user.value.userId,
      reason: reportReason.value,
      description: reportDescription.value.trim(),
    });
    ElMessage.success('收到你的反馈');
    reportVisible.value = false;
  } finally {
    reporting.value = false;
  }
}

async function loadDynamics() {
  if (dynamics.value.length) return;
  const data = await getUserDynamics(route.params.id, { page: 1, pageSize: 50 });
  dynamics.value = data.list;
}

async function loadCollects() {
  if (!user.value?.isSelf || collects.value.length) return;
  const data = await listCollects({ page: 1, pageSize: 20 });
  collects.value = data.list;
}

async function loadCollections() {
  if (collections.value.length) return;
  const data = await getUserCollections(route.params.id);
  collections.value = data.list;
}

function onTabChange(name) {
  if (name === 'dynamics') loadDynamics();
  if (name === 'collects') loadCollects();
  if (name === 'collections') loadCollections();
}

function changeCategory(value) {
  if (category.value === value) return;
  category.value = value;
  page.value = 1;
  load();
}

function onPageChange(value) {
  page.value = value;
  load();
}

function play(demo) {
  player.playDemo(demo);
  ElMessage.success(`已加入播放队列：${demo.title}`);
}

watch(
  () => route.params.id,
  () => {
    page.value = 1;
    category.value = 0;
    load();
  }
);

onMounted(load);
</script>

<style scoped>
.stat-link {
  color: inherit;
  text-decoration: none;
}

.stat-link:hover strong {
  color: var(--el-color-primary);
}

.dynamic-list { display: grid; gap: 10px; }
.dynamic-card { display: flex; gap: 12px; padding: 12px; border: 1px solid var(--yy-line); border-radius: 12px; transition: border-color .16s ease; }
.dynamic-card:hover { border-color: #8d80ee; }
.dynamic-cover { width: 64px; height: 64px; flex: 0 0 64px; display: grid; place-items: center; overflow: hidden; border-radius: 9px; background: var(--yy-bg-soft); color: var(--yy-ink-3); font-size: 11px; }
.dynamic-cover img { width: 100%; height: 100%; object-fit: cover; }
.dynamic-main { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.dynamic-type { width: fit-content; padding: 1px 6px; border-radius: 4px; background: rgba(108, 92, 231, .1); color: #6c5ce7; font-size: 10px; }
.dynamic-main strong { font-size: 14px; }
.dynamic-main p { margin: 0; color: var(--yy-ink-3); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dynamic-main small { color: var(--yy-ink-3); font-size: 11px; }

.creator-tabs {
  margin-top: 6px;
}

.creator-filter {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin: 6px 0 18px;
}

.creator-pill {
  padding: 7px 15px;
  border-radius: 999px;
  border: 1px solid var(--yy-line);
  background: transparent;
  color: var(--yy-text-2);
  font-size: 12.5px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.creator-pill:hover {
  color: var(--yy-text);
  border-color: var(--yy-line-strong);
}

.creator-pill.active {
  background: var(--el-color-primary);
  border-color: var(--el-color-primary);
  color: #fff;
}

.creator-hero {
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  gap: 24px;
  padding: 28px;
  border-radius: 20px;
  border: 1px solid var(--yy-line);
  background: linear-gradient(150deg, rgba(171, 190, 255, 0.14), rgba(255, 255, 255, 0.04));
  backdrop-filter: blur(18px);
  margin-bottom: 26px;
  color: var(--yy-text);
}

.hero-glow {
  position: absolute;
  width: 280px;
  height: 280px;
  right: -60px;
  top: -120px;
  border-radius: 50%;
  background: rgba(108, 92, 231, 0.4);
  filter: blur(80px);
}

.hero-avatar {
  border: 2px solid rgba(255, 255, 255, 0.25);
  flex-shrink: 0;
  z-index: 1;
}

.hero-main {
  flex: 1;
  min-width: 0;
  z-index: 1;
}

.name-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.name-row h1 {
  margin: 0;
  font-size: 26px;
  font-weight: 600;
  color: #f5f7ff;
}

.deleted-chip,
.banned-chip,
.banned-chip {
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 10.5px;
  background: rgba(245, 108, 108, 0.16);
  color: #f56c6c;
}

.admin-chip {
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 10.5px;
  background: rgba(255, 255, 255, 0.1);
  color: var(--yy-text-2);
}

.admin-chip {
  background: rgba(108, 92, 231, 0.4);
  color: #e6e2ff;
}

.creator-tags {
  display: flex;
  gap: 7px;
  flex-wrap: wrap;
  margin: 8px 0 10px;
}

.creator-tags span {
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--yy-line);
  color: var(--yy-text-3);
  font-size: 11px;
}

.collection-mini-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 14px;
}

.collection-mini {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 12px;
  border-radius: 14px;
  border: 1px solid var(--yy-line);
  background: var(--yy-bg-soft);
  color: var(--yy-text);
}

.mini-cover {
  aspect-ratio: 16 / 9;
  border-radius: 9px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, rgba(167, 139, 250, 0.18), rgba(80, 70, 140, 0.2));
  color: var(--yy-text-2);
  font-size: 28px;
}

.mini-cover img { width: 100%; height: 100%; object-fit: cover; }
.collection-mini small { color: var(--yy-text-3); font-size: 11px; }

.bio {
  margin: 8px 0 14px;
  font-size: 13px;
  line-height: 1.8;
  color: var(--yy-text-2);
  max-width: 620px;
}

.hero-stats {
  display: flex;
  gap: 34px;
}

.hero-stats div {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.hero-stats strong {
  font-size: 16px;
  font-weight: 600;
  color: #f5f7ff;
}

.hero-stats span {
  font-size: 10.5px;
  color: var(--yy-text-3);
}

.hero-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  z-index: 1;
}

.list-heading {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 16px;
}

.list-heading h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--yy-text);
}

@media (max-width: 767px) {
  .creator-hero {
    flex-direction: column;
    align-items: flex-start;
    padding: 20px;
  }
  .hero-stats {
    gap: 20px;
  }
  .hero-actions {
    width: 100%;
  }
}
</style>
