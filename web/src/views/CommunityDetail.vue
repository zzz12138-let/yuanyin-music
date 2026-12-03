<template>
  <div v-if="community" class="page-wrap">
    <div class="community-hero" :style="community.coverUrl ? { backgroundImage: `url(${community.coverUrl})` } : {}">
      <div class="hero-shade">
        <div class="hero-top">
          <span class="community-no">#{{ community.communityNo }}</span>
          <div class="hero-actions">
            <router-link v-if="community.role && community.role <= 2" :to="`/community/${community.communityId}/manage`">
              <el-button size="small" round>管理社群</el-button>
            </router-link>
            <el-button v-if="community.role === 1" size="small" round @click="router.push(`/community/${community.communityId}/edit`)">
              编辑资料
            </el-button>
            <el-button v-if="community.isMember && !community.readOnly" size="small" round :disabled="checkin.checkedInToday" @click="doCheckin">
              {{ checkin.checkedInToday ? `今日已签到 · 连续 ${checkin.streak} 天` : '每日签到' }}
            </el-button>
            <el-button v-if="community.isMember" size="small" round plain @click="exit">退出</el-button>
          </div>
        </div>
        <h1>{{ community.name }}</h1>
        <p>{{ community.description || '还没有写简介' }}</p>
        <div class="hero-meta">
          <span>{{ community.memberCount }} 位成员</span>
          <span>{{ community.postCount }} 篇帖子</span>
          <span>{{ community.isPublic ? '公开社群' : '私密社群' }}</span>
        </div>
      </div>
    </div>

    <div v-if="community.readOnly" class="readonly-banner">
      <strong>社群处于只读期</strong>
      <span>{{ community.dissolveStatus === 2 ? '社群已归档，内容仅可浏览。' : '7 天内可撤销解散，期间暂停发帖与互动。' }}</span>
      <el-button v-if="community.role === 1 && community.dissolveStatus === 1" link type="primary" @click="undoDissolve">撤销解散</el-button>
    </div>

    <div v-if="community.announcement" class="announcement">
      <strong>公告</strong>
      <p class="announcement-text">{{ community.announcement }}</p>
    </div>

    <div v-if="!community.isMember" class="join-card section-card">
      <h3>加入这个社群</h3>
      <p v-if="community.applyPending">申请已提交，等群主审核。</p>
      <template v-else>
        <p>{{ joinHint }}</p>
        <el-button type="primary" round @click="startJoin">申请加入</el-button>
      </template>
    </div>

    <template v-else>
      <div v-if="!community.readOnly" class="section-card post-editor">
        <h3>发一篇帖子</h3>
        <el-input v-model="postContent" type="textarea" :rows="3" maxlength="5000" show-word-limit placeholder="分享一段灵感、一个问题，或者一次合作…" />
        <ImageUploader v-model="postImages" :initial-previews="postPreviews" />
        <div class="post-tools">
          <el-button size="small" round plain @click="openDemoPicker">插入作品</el-button>
          <span v-if="selectedDemo" class="selected-demo">
            {{ selectedDemo.title }}
            <button type="button" @click="selectedDemo = null">×</button>
          </span>
        </div>
        <div class="editor-foot">
          <el-button type="primary" :loading="posting" @click="submitPost">发布帖子</el-button>
        </div>
      </div>

      <div v-if="site.features.RELAY" class="section-card relay-entry-card">
        <div>
          <strong>社群共创接力</strong>
          <p>围绕一个主题，一人一棒把作品接起来。群主或管理员可以发起。</p>
        </div>
        <el-button size="small" round @click="router.push(`/relays?communityId=${community.communityId}`)">查看社群接力</el-button>
      </div>

      <div class="list-heading post-list-head">
        <div class="post-tabs">
          <button type="button" :class="{ active: activeTab === 'all' }" @click="switchTab('all')">全部</button>
          <button type="button" :class="{ active: activeTab === 'featured' }" @click="switchTab('featured')">精华</button>
        </div>
        <el-input v-model="keyword" placeholder="搜索本社群帖子" clearable style="width: 220px" @keyup.enter="loadPosts" @clear="loadPosts" />
      </div>

      <div v-if="loading" class="section-card"><el-skeleton :rows="4" animated /></div>
      <div v-else-if="!posts.length" class="section-card empty-card">{{ activeTab === 'featured' ? '还没有精华帖，群主可以把优质内容加精' : keyword ? '没有找到匹配的帖子' : '还没有帖子，来开个头吧' }}</div>
      <div v-else class="post-list">
        <article v-for="post in posts" :key="post.postId" class="post-card">
          <div class="post-head">
            <router-link :to="`/creator/${post.author.userId}`" class="author">
              <el-avatar :size="30" :src="fileUrl(post.author.avatar)" alt="用户头像" />
              <span>{{ post.author.nickname }}</span>
              <span v-if="post.author.banned" class="banned-chip">已封禁</span>
            </router-link>
            <span v-if="post.isPinned" class="pin-tag">置顶</span>
            <span v-if="post.isFeatured" class="feature-tag">精华</span>
            <small>{{ formatDateTime(post.createdAt) }}</small>
          </div>
          <p class="post-content" @click="router.push(`/community/post/${post.postId}`)">{{ post.content }}</p>
          <div v-if="post.images?.length" class="post-images">
            <img v-for="(img, index) in post.images.slice(0, 3)" :key="index" :src="img" :alt="`帖子配图 ${index + 1}`" loading="lazy" />
          </div>
          <div v-if="post.demo" class="post-demo" :class="{ muted: !post.demo.available }">
            <img v-if="post.demo.coverUrl" :src="post.demo.coverUrl" :alt="post.demo.title" loading="lazy" />
            <div class="post-demo-info">
              <strong>{{ post.demo.title }}</strong>
              <small>{{ post.demo.available ? '站内作品' : '作品已下架' }}</small>
            </div>
            <el-button size="small" round :disabled="!post.demo.available" @click="playPostDemo(post.demo)">
              播放
            </el-button>
            <router-link :to="`/demo/${post.demo.demoId}`" class="demo-link">详情</router-link>
          </div>
          <div class="post-actions">
            <button type="button" :class="{ liked: post.liked }" :disabled="community.readOnly" @click="toggleLike(post)">
              {{ post.liked ? '已赞' : '赞' }} {{ post.likeCount || '' }}
            </button>
            <router-link :to="`/community/post/${post.postId}`">评论 {{ post.commentCount || 0 }}</router-link>
            <template v-if="community.role && community.role <= 2">
              <button type="button" @click="toggleFeature(post)">{{ post.isFeatured ? '取消精华' : '加精' }}</button>
              <button type="button" @click="togglePin(post)">{{ post.isPinned ? '取消置顶' : '置顶' }}</button>
            </template>
          </div>
        </article>
      </div>
    </template>

    <el-dialog v-model="demoPickerVisible" title="插入我的作品" width="520px">
      <el-input v-model="demoKeyword" placeholder="搜索作品标题" clearable />
      <div class="demo-picker">
        <button v-for="demo in filteredDemos" :key="demo.demoId" type="button" @click="pickDemo(demo)">
          <img :src="fileUrl(demo.coverUrl)" :alt="demo.title" loading="lazy" />
          <span>{{ demo.title }}</span>
        </button>
        <p v-if="!filteredDemos.length" class="muted">没有匹配的公开作品</p>
      </div>
    </el-dialog>

    <el-dialog v-model="joinVisible" :title="community.joinMode === 2 ? '输入入群密码' : '申请加入'" width="420px">
      <el-input v-if="community.joinMode === 2" v-model="joinPassword" type="password" show-password placeholder="入群密码" />
      <el-input v-else v-model="applyReason" type="textarea" :rows="3" maxlength="200" show-word-limit placeholder="简单说说你想加入的原因" />
      <template #footer>
        <el-button @click="joinVisible = false">取消</el-button>
        <el-button type="primary" :loading="joining" @click="confirmJoin">确认</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  applyCommunity,
  createCommunityPost,
  featureCommunityPost,
  pinCommunityPost,
  exitCommunity,
  cancelDissolve,
  getCommunity,
  getCommunityPosts,
  joinCommunity,
  likeCommunityPost,
  unlikeCommunityPost,
} from '@/api/community';
import ImageUploader from '@/components/ImageUploader.vue';
import { getDemo, listMine } from '@/api/demo';
import { usePlayerStore } from '@/store/player';
import { useSiteStore } from '@/store/site';
import { fileUrl } from '@/utils/media';
import { formatDateTime } from '@/utils/format';

const route = useRoute();
const router = useRouter();
const player = usePlayerStore();
const site = useSiteStore();
const community = ref(null);
const posts = ref([]);
const loading = ref(true);
const activeTab = ref('all');
const checkin = ref({ checkedInToday: false, streak: 0 });
const keyword = ref('');
const postContent = ref('');
const postImages = ref([]);
const postPreviews = ref([]);
const posting = ref(false);
const demoPickerVisible = ref(false);
const demoKeyword = ref('');
const myDemos = ref([]);
const selectedDemo = ref(null);
const joinVisible = ref(false);
const joinPassword = ref('');
const applyReason = ref('');
const joining = ref(false);

const filteredDemos = computed(() => {
  const keyword = demoKeyword.value.trim().toLowerCase();
  return myDemos.value.filter((demo) => !keyword || String(demo.title || '').toLowerCase().includes(keyword));
});

const joinHint = computed(() => {
  if (!community.value) return '';
  if (community.value.joinMode === 2) return '这个社群需要密码加入。';
  if (community.value.joinMode === 3) return '这个社群需要群主审核。';
  return '点击即可加入。';
});

async function doCheckin() {
  if (checkin.value.checkedInToday) return;
  const data = await checkinCommunity(route.params.id);
  checkin.value = data;
  ElMessage.success(`签到成功，已连续 ${data.streak} 天`);
}

async function load() {
  const data = await getCommunity(route.params.id);
  community.value = data;
  if (data.isMember) {
    await loadPosts();
    checkin.value = await getCommunityCheckin(route.params.id).catch(() => checkin.value);
  }
  loading.value = false;
}

async function loadPosts() {
  const data = await getCommunityPosts(route.params.id, {
    page: 1,
    pageSize: 50,
    keyword: keyword.value.trim() || undefined,
    featured: activeTab.value === 'featured' ? 1 : undefined,
  });
  posts.value = data.list;
}

function switchTab(tab) {
  activeTab.value = tab;
  loadPosts();
}

async function toggleFeature(post) {
  await featureCommunityPost(post.postId, !post.isFeatured);
  ElMessage.success(post.isFeatured ? '已取消精华' : '已加精');
  await loadPosts();
}

async function togglePin(post) {
  await pinCommunityPost(post.postId, !post.isPinned);
  ElMessage.success(post.isPinned ? '已取消置顶' : '已置顶');
  await loadPosts();
}

function startJoin() {
  joinPassword.value = '';
  applyReason.value = '';
  if (community.value.joinMode === 1) {
    confirmJoin();
    return;
  }
  joinVisible.value = true;
}

async function confirmJoin() {
  joining.value = true;
  try {
    if (community.value.joinMode === 2) {
      await joinCommunity(community.value.communityId, joinPassword.value);
      ElMessage.success('已加入社群');
    } else if (community.value.joinMode === 3) {
      await applyCommunity(community.value.communityId, applyReason.value);
      ElMessage.success('申请已提交');
    } else {
      await joinCommunity(community.value.communityId);
      ElMessage.success('已加入社群');
    }
    joinVisible.value = false;
    await load();
  } finally {
    joining.value = false;
  }
}

async function openDemoPicker() {
  demoPickerVisible.value = true;
  if (myDemos.value.length) return;
  const data = await listMine({ page: 1, pageSize: 50 });
  myDemos.value = (data.list || []).filter((demo) => demo.isPublic !== false);
}

function pickDemo(demo) {
  selectedDemo.value = demo;
  demoPickerVisible.value = false;
}

async function playPostDemo(demo) {
  if (!demo?.available) {
    ElMessage.warning('这个作品已下架');
    return;
  }
  if (player.current?.demoId === demo.demoId) {
    player.toggle();
    return;
  }
  const data = await getDemo(demo.demoId);
  player.playDemo(data);
}

async function submitPost() {
  if (!postContent.value.trim()) {
    ElMessage.warning('写点什么再发布吧');
    return;
  }
  posting.value = true;
  try {
    await createCommunityPost(community.value.communityId, {
      content: postContent.value.trim(),
      images: postImages.value,
      demoId: selectedDemo.value?.demoId || null,
    });
    postContent.value = '';
    postImages.value = [];
    postPreviews.value = [];
    selectedDemo.value = null;
    ElMessage.success('帖子已发布');
    await loadPosts();
  } finally {
    posting.value = false;
  }
}

async function toggleLike(post) {
  if (post.liked) await unlikeCommunityPost(post.postId);
  else await likeCommunityPost(post.postId);
  post.liked = !post.liked;
  post.likeCount = Math.max(0, Number(post.likeCount || 0) + (post.liked ? 1 : -1));
}

async function undoDissolve() {
  await cancelDissolve(community.value.communityId);
  ElMessage.success('已撤销解散');
  await load();
}

async function exit() {
  try {
    await ElMessageBox.confirm('退出后需要重新加入，确定退出吗？', '退出社群', { type: 'warning' });
  } catch {
    return;
  }
  await exitCommunity(community.value.communityId);
  ElMessage.success('已退出社群');
  router.push('/communities');
}

onMounted(load);
</script>

<style scoped>
.community-hero {
  border-radius: 18px;
  overflow: hidden;
  background: linear-gradient(135deg, #2c2752, #171528);
  background-size: cover;
  background-position: center;
  margin-bottom: 18px;
}

.hero-shade {
  padding: 24px;
  background: linear-gradient(180deg, rgba(12, 12, 24, 0.2), rgba(12, 12, 24, 0.78));
}

.hero-top {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: center;
}

.community-no {
  color: rgba(255, 255, 255, 0.6);
  font-size: 12px;
}

.hero-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.community-hero h1 {
  margin: 18px 0 6px;
  font-size: 26px;
  color: #fff;
}

.community-hero p {
  margin: 0;
  color: rgba(255, 255, 255, 0.7);
  font-size: 13px;
}

.hero-meta {
  display: flex;
  gap: 16px;
  margin-top: 12px;
  color: rgba(255, 255, 255, 0.55);
  font-size: 12px;
}

.announcement {
  padding: 14px 18px;
  border-radius: 13px;
  background: rgba(167, 139, 250, 0.08);
  border: 1px solid rgba(167, 139, 250, 0.2);
  margin-bottom: 18px;
}

.announcement strong {
  font-size: 12px;
  color: #b7a5ff;
}

.announcement p { white-space: pre-wrap;
  margin: 4px 0 0;
  font-size: 13px;
}

.join-card p {
  color: var(--yy-text-3);
  font-size: 13px;
}

.relay-entry-card { display: flex; justify-content: space-between; align-items: center; gap: 16px; margin-bottom: 18px; }
.relay-entry-card strong { font-size: 14px; }
.relay-entry-card p { margin: 5px 0 0; color: var(--yy-ink-3); font-size: 12px; line-height: 1.6; }
.post-editor h3 {
  margin: 0 0 12px;
  font-size: 15px;
}

.editor-foot {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.post-list-head {
  gap: 12px;
  flex-wrap: wrap;
}

.post-tabs {
  display: flex;
  gap: 6px;
}

.post-tabs button {
  border: 1px solid var(--yy-line);
  background: transparent;
  color: var(--yy-text-2);
  border-radius: 999px;
  padding: 5px 14px;
  font-size: 12px;
  cursor: pointer;
}

.post-tabs button.active {
  border-color: var(--yy-accent);
  color: var(--yy-accent);
  background: rgba(167, 139, 250, 0.1);
}

.feature-tag {
  padding: 1px 6px;
  border-radius: 6px;
  background: rgba(234, 179, 8, 0.14);
  color: #d9b45b;
  font-size: 10px;
}

.post-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.post-card {
  padding: 16px 18px;
  border-radius: 15px;
  background: var(--yy-bg-soft);
  border: 1px solid var(--yy-line);
}

.post-head {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 12px;
}

.post-head .author {
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--yy-text);
}

.post-head small {
  margin-left: auto;
  color: var(--yy-text-3);
}

.pin-tag {
  padding: 1px 6px;
  border-radius: 5px;
  background: rgba(167, 139, 250, 0.2);
  color: #b7a5ff;
  font-size: 10px;
}

.post-content {
  margin: 12px 0;
  line-height: 1.8;
  white-space: pre-wrap;
  cursor: pointer;
}

.post-images {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
  margin-bottom: 10px;
}

.post-images img {
  width: 100%;
  height: 130px;
  object-fit: cover;
  border-radius: 9px;
}

.post-actions {
  display: flex;
  gap: 16px;
  font-size: 12px;
  color: var(--yy-text-3);
}

.post-actions button {
  border: none;
  background: none;
  color: var(--yy-text-3);
  cursor: pointer;
}

.post-actions button.liked {
  color: var(--el-color-primary);
}
.post-tools {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 10px;
}

.selected-demo {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--yy-text-2);
}

.selected-demo button {
  border: 0;
  background: none;
  color: var(--yy-text-3);
  cursor: pointer;
  font-size: 14px;
}

.post-demo {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 10px;
  padding: 8px 10px;
  border: 1px solid var(--yy-line);
  border-radius: 10px;
  background: var(--yy-bg-soft);
}

.post-demo.muted { opacity: 0.6; }
.post-demo img { width: 42px; height: 42px; border-radius: 8px; object-fit: cover; }
.post-demo-info { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; }
.post-demo-info strong { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.post-demo-info small { color: var(--yy-text-3); font-size: 11px; }
.demo-link { font-size: 12px; color: var(--yy-text-3); }
.demo-picker { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 12px; max-height: 340px; overflow: auto; }
.demo-picker button { display: flex; align-items: center; gap: 8px; padding: 8px; border: 1px solid var(--yy-line); border-radius: 10px; background: transparent; cursor: pointer; text-align: left; }
.demo-picker button:hover { border-color: var(--yy-accent); }
.demo-picker img { width: 34px; height: 34px; border-radius: 6px; object-fit: cover; }
.demo-picker span { font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.readonly-banner {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin: 14px 0;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid rgba(230, 162, 60, 0.35);
  background: rgba(230, 162, 60, 0.08);
  font-size: 13px;
}
.readonly-banner span { color: var(--yy-text-2); }
.banned-chip {
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(245, 108, 108, 0.14);
  color: #f56c6c;
  font-size: 10px;
}
@media (max-width: 640px) {
  .post-actions button,
  .post-actions a {
    min-height: 44px;
    display: inline-flex;
    align-items: center;
  }
  .editor-foot .el-button,
  .post-tools .el-button {
    min-height: 44px;
  }
}
</style>
