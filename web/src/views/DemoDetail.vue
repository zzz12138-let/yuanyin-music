<template>
  <div>
    <div v-if="loading" class="section-card">
      <el-skeleton :rows="8" animated />
    </div>

    <template v-else-if="demo">
      <div class="detail-layout">
        <!-- 左侧：深色播放主区 -->
        <section class="play-panel">
          <div class="panel-glow"></div>
          <div class="big-cover" :class="{ breathing: isCurrentPlaying }">
            <img :src="fileUrl(demo.coverUrl)" :alt="demo.title" />
            <div v-if="!demo.isAvailable" class="unavailable-mask">作品已失效</div>
          </div>

          <div class="panel-info">
            <div class="chips">
              <span class="chip">{{ demo.categoryLabel }}</span>
              <span v-if="!demo.isPublic" class="chip private">私密作品</span>
              <span v-if="demo.isDeleted" class="chip danger">回收站中</span>
            </div>

            <h1>{{ demo.title }}</h1>
            <router-link v-if="demo.sourceRecruit" :to="`/recruit/${demo.sourceRecruit.recruitId}`" class="source-recruit">
              本作品来自联合创作招募《{{ demo.sourceRecruit.title }}》
            </router-link>

            <router-link :to="`/creator/${demo.userId}`" class="author-link">
              <el-avatar :size="36" :src="fileUrl(demo.author?.avatar)" alt="用户头像" />
              <span class="author-text">
                <strong>{{ demo.author?.nickname || '已注销用户' }}</strong>
                <span v-if="demo.author?.banned" class="banned-chip">已封禁</span>
                <small>查看创作者主页</small>
              </span>
              <el-icon class="arrow"><ArrowRight /></el-icon>
            </router-link>

            <div v-if="!demo.isOwner" class="author-actions">
              <FollowButton :user-id="demo.userId" size="small" />
              <el-button size="small" round @click="goMessage">私信</el-button>
              <el-button size="small" round plain type="danger" @click="blockAuthor">拉黑</el-button>
            </div>

            <button class="play-cta" type="button" :disabled="!demo.isAvailable" @click="play">
              <el-icon><component :is="isCurrentPlaying ? 'VideoPause' : 'VideoPlay'" /></el-icon>
              {{ isCurrentPlaying ? '正在播放' : '播放并加入队列' }}
            </button>

            <div class="soft-stats">
              <span>{{ formatCount(demo.playCount) }} 次播放</span>
              <span>{{ formatCount(demo.collectCount) }} 人收藏</span>
              <span>{{ formatDuration(demo.duration) }}</span>
            </div>
          </div>
        </section>

        <!-- 右侧：白色信息卡 -->
        <section class="section-card info-card">
          <div class="action-row">
            <el-button
              :type="demo.isCollected ? 'primary' : 'default'"
              :plain="!demo.isCollected"
              :disabled="!demo.isAvailable"
              @click="toggleCollect"
            >
              <el-icon><Star /></el-icon>
              {{ demo.isCollected ? '已收藏' : '收藏' }}
            </el-button>
            <el-button :disabled="!demo.isAvailable" @click="openAddToPlaylist">
              <el-icon><FolderAdd /></el-icon>添加歌单
            </el-button>
            <el-button @click="openShare">
              <el-icon><Share /></el-icon>分享
            </el-button>
            <el-button v-if="demo.allowDownload && demo.isAvailable" @click="download">
              <el-icon><Download /></el-icon>下载
            </el-button>
            <el-button v-if="!demo.isOwner" text type="danger" @click="openReport">
              <el-icon><Warning /></el-icon>举报
            </el-button>
          </div>

          <div v-if="demo.tags?.length" class="tag-row">
            <button v-for="tag in demo.tags" :key="tag" type="button" class="tag-pill" @click="goTag(tag)">
              # {{ tag }}
            </button>
          </div>

          <div v-if="demo.isOwner" class="owner-row">
            <el-button size="small" text type="primary" @click="$router.push(`/demo/${demo.demoId}/edit`)">
              编辑作品
            </el-button>
            <el-button size="small" text type="danger" @click="remove">删除作品</el-button>
            <span class="form-hint">已修改 {{ demo.editCount }}/3 次</span>
          </div>

          <div class="soft-divider"></div>

          <h3 class="block-title">作品简介</h3>
          <p class="desc">{{ demo.description || '创作者还没有写下简介，先听听看吧。' }}</p>

          <template v-if="demo.lyrics">
            <div class="soft-divider"></div>
            <h3 class="block-title">歌词</h3>
            <pre class="lyrics">{{ demo.lyrics }}</pre>
          </template>

          <div class="soft-divider"></div>
          <h3 class="block-title">作品信息</h3>
          <dl class="meta-grid">
            <div><dt>分类</dt><dd>{{ demo.categoryLabel }}</dd></div>
            <div><dt>文件大小</dt><dd>{{ formatSize(demo.fileSize) }}</dd></div>
            <div><dt>发布时间</dt><dd>{{ formatDateTime(demo.createdAt) }}</dd></div>
            <div><dt>更新时间</dt><dd>{{ formatDateTime(demo.updatedAt) }}</dd></div>
            <div><dt>下载权限</dt><dd>{{ demo.allowDownload ? '允许下载' : '仅站内试听' }}</dd></div>
            <div><dt>作品状态</dt><dd>{{ demo.isAvailable ? '可播放' : '不可用' }}</dd></div>
          </dl>
        </section>
      </div>

      <!-- 分享对话框 -->
      <el-dialog v-model="shareVisible" title="分享作品" width="480px">
        <p class="share-label">作品页面链接</p>
        <el-input :model-value="pageLink" readonly>
          <template #append><el-button @click="copy(pageLink)">复制</el-button></template>
        </el-input>

        <template v-if="demo.isOwner">
          <div class="soft-divider"></div>
          <p class="share-label">私密分享链接（仅登录用户可访问）</p>

          <div v-if="demo.share?.active" class="active-share">
            <el-input :model-value="privateLink" readonly>
              <template #append><el-button @click="copy(privateLink)">复制</el-button></template>
            </el-input>
            <p class="form-hint">
              {{ demo.share.permanent ? '永久有效' : `有效期至 ${formatDateTime(demo.share.expireAt)}` }}
            </p>
            <el-button size="small" type="danger" plain @click="revoke">撤销分享链接</el-button>
          </div>

          <div v-else class="create-share">
            <el-radio-group v-model="expireDays">
              <el-radio-button :value="1">1 天</el-radio-button>
              <el-radio-button :value="3">3 天</el-radio-button>
              <el-radio-button :value="7">7 天</el-radio-button>
              <el-radio-button :value="30">30 天</el-radio-button>
              <el-radio-button :value="0">永久</el-radio-button>
            </el-radio-group>
            <el-button type="primary" :loading="shareLoading" @click="generate">生成分享链接</el-button>
          </div>
        </template>

        <template #footer>
          <el-button @click="shareVisible = false">关闭</el-button>
        </template>
      </el-dialog>

      <!-- 举报作品 -->
      <el-dialog v-model="reportVisible" title="举报作品" width="460px">
        <p class="share-label">违规类型</p>
        <el-select v-model="reportReason" placeholder="选择违规类型" style="width: 100%">
          <el-option v-for="item in REPORT_REASONS" :key="item" :label="item" :value="item" />
        </el-select>
        <p class="share-label" style="margin-top: 16px">补充说明（选填）</p>
        <el-input
          v-model="reportDescription"
          type="textarea"
          :rows="3"
          maxlength="300"
          show-word-limit
          placeholder="可以描述具体问题，帮助我们更快判断。"
        />
        <template #footer>
          <el-button @click="reportVisible = false">取消</el-button>
          <el-button type="primary" :loading="reportSubmitting" @click="submitReport">提交举报</el-button>
        </template>
      </el-dialog>

      <!-- 添加到歌单 -->
      <el-dialog v-model="playlistVisible" title="添加到歌单" width="440px">
        <div v-if="playlistLoading" class="form-hint">正在加载歌单…</div>
        <div v-else-if="!myPlaylists.length" class="empty-block" style="padding: 30px 12px">
          <p>还没有创建歌单</p>
          <el-button type="primary" size="small" round style="margin-top: 12px" @click="$router.push('/my/playlists')">
            去创建
          </el-button>
        </div>
        <el-radio-group v-else v-model="selectedPlaylist" class="playlist-choices">
          <el-radio v-for="item in myPlaylists" :key="item.playlistId" :value="item.playlistId" border>
            {{ item.title }}
            <span class="muted">（{{ item.itemCount ?? 0 }} 首）</span>
          </el-radio>
        </el-radio-group>
        <template #footer>
          <el-button @click="playlistVisible = false">取消</el-button>
          <el-button type="primary" :disabled="!selectedPlaylist" :loading="adding" @click="addToPlaylist">添加</el-button>
        </template>
      </el-dialog>

      <CreatorQuizSection :demo-id="demo.demoId" :demo-title="demo.title" :is-owner="demo.isOwner" />
      <VersionSection :demo-id="demo.demoId" :title="demo.title" :is-owner="demo.isOwner" @changed="load" />
      <JournalSection :demo-id="demo.demoId" :is-owner="demo.isOwner" />
      <CommentSection :target-type="1" :target-id="demo.demoId" :can-manage="demo.isOwner" />
    </template>

    <EmptyState v-else icon="Warning" title="作品不存在或无权访问" description="它可能已被删除、设为私密，或链接已经失效">
      <el-button type="primary" round @click="$router.push('/')">回到发现音乐</el-button>
    </EmptyState>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import EmptyState from '@/components/EmptyState.vue';
import {
  createShare,
  getDemo,
  getDownloadUrl,
  getShare,
  removeDemo,
  revokeShare,
} from '@/api/demo';
import { toggleCollect as toggleCollectApi } from '@/api/collect';
import { createReport } from '@/api/report';
import { addPlaylistItem, listPlaylists } from '@/api/playlist';
import { usePlayerStore } from '@/store/player';
import { blockUser } from '@/api/socialSettings';
import CommentSection from '@/components/CommentSection.vue';
import CreatorQuizSection from '@/components/CreatorQuizSection.vue';
import VersionSection from '@/components/VersionSection.vue';
import JournalSection from '@/components/JournalSection.vue';
import FollowButton from '@/components/FollowButton.vue';
import { fileUrl } from '@/utils/media';
import { appUrl } from '@/utils/appUrl';
import { formatCount, formatDateTime, formatDuration, formatSize } from '@/utils/format';

const route = useRoute();
const router = useRouter();
const player = usePlayerStore();

const demo = ref(null);
const loading = ref(true);

const shareVisible = ref(false);
const shareLoading = ref(false);
const expireDays = ref(7);

const playlistVisible = ref(false);
const playlistLoading = ref(false);
const myPlaylists = ref([]);
const selectedPlaylist = ref(null);
const adding = ref(false);

const REPORT_REASONS = ['违规内容', '低俗色情', '侵权盗用', '虚假信息', '其他'];
const reportVisible = ref(false);
const reportReason = ref('');
const reportDescription = ref('');
const reportSubmitting = ref(false);

function goMessage() {
  router.push(`/messages?peer=${demo.value.userId}`);
}

async function blockAuthor() {
  try {
    await ElMessageBox.confirm('拉黑后对方将无法与你评论、私信、互动，但仍可浏览你的公开内容。', '拉黑创作者', { type: 'warning' });
  } catch {
    return;
  }
  await blockUser(demo.value.userId);
  ElMessage.success('已加入黑名单');
  router.push('/');
}

const isCurrentPlaying = computed(
  () => player.isPlaying && player.current?.demoId === demo.value?.demoId
);
const pageLink = computed(() => (demo.value ? appUrl(`/demo/${demo.value.demoId}`) : ''));
const privateLink = computed(() =>
  demo.value?.share?.key ? appUrl(`/share/${demo.value.share.key}`) : ''
);

async function load() {
  loading.value = true;
  try {
    demo.value = await getDemo(route.params.id);
  } catch {
    demo.value = null;
  } finally {
    loading.value = false;
  }
}

function play() {
  if (player.current?.demoId === demo.value.demoId && player.isPlaying) {
    player.toggle();
    return;
  }
  player.playDemo(demo.value);
  ElMessage.success('已加入播放队列');
}

function openReport() {
  reportReason.value = '';
  reportDescription.value = '';
  reportVisible.value = true;
}

async function submitReport() {
  if (!reportReason.value) {
    ElMessage.warning('先选择一下违规类型');
    return;
  }
  reportSubmitting.value = true;
  try {
    await createReport({
      targetType: 1,
      targetId: demo.value.demoId,
      reason: reportReason.value,
      description: reportDescription.value.trim(),
    });
    ElMessage.success('收到你的反馈，我们会尽快处理');
    reportVisible.value = false;
  } catch {
    /* 已提示 */
  } finally {
    reportSubmitting.value = false;
  }
}

async function toggleCollect() {
  const result = await toggleCollectApi(demo.value.demoId);
  demo.value.isCollected = result.collected;
  demo.value.collectCount = result.collectCount;
}

function goTag(tag) {
  router.push(`/tag/${encodeURIComponent(tag)}`);
}

async function download() {
  const data = await getDownloadUrl(demo.value.demoId);
  window.open(data.url, '_blank');
}

async function openShare() {
  shareVisible.value = true;
  if (!demo.value.isOwner) return;
  try {
    const data = await getShare(demo.value.demoId);
    demo.value.share = {
      key: data.shareKey,
      expireAt: data.expireAt,
      active: data.active,
      permanent: data.permanent,
    };
  } catch {
    /* 分享信息加载失败不阻塞页面 */
  }
}

async function generate() {
  shareLoading.value = true;
  try {
    const data = await createShare(demo.value.demoId, expireDays.value);
    demo.value.share = {
      key: data.shareKey,
      expireAt: data.expireAt,
      active: true,
      permanent: data.permanent,
    };
    ElMessage.success('分享链接已生成');
  } catch {
    /* 已提示 */
  } finally {
    shareLoading.value = false;
  }
}

async function revoke() {
  try {
    await ElMessageBox.confirm('撤销后该链接立即失效，确定撤销吗？', '撤销分享', {
      confirmButtonText: '撤销',
      cancelButtonText: '取消',
      type: 'warning',
    });
  } catch {
    return;
  }
  await revokeShare(demo.value.demoId);
  demo.value.share = { key: null, expireAt: null, active: false, permanent: false };
  ElMessage.success('分享链接已撤销');
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    ElMessage.success('链接已复制');
  } catch {
    ElMessage.warning('复制失败，请手动复制');
  }
}

async function openAddToPlaylist() {
  playlistVisible.value = true;
  playlistLoading.value = true;
  selectedPlaylist.value = null;
  try {
    const data = await listPlaylists({ scope: 'mine' });
    myPlaylists.value = data.list;
  } catch {
    myPlaylists.value = [];
  } finally {
    playlistLoading.value = false;
  }
}

async function addToPlaylist() {
  adding.value = true;
  try {
    const result = await addPlaylistItem(selectedPlaylist.value, demo.value.demoId);
    ElMessage.success(result.added ? '已添加到歌单' : '该作品已在歌单中');
    playlistVisible.value = false;
  } catch {
    /* 已提示 */
  } finally {
    adding.value = false;
  }
}

async function remove() {
  try {
    await ElMessageBox.confirm(
      '删除后作品会立即从公开页面下架，并进入回收站保留 30 天。确定删除吗？',
      '删除作品',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
    );
  } catch {
    return;
  }
  await removeDemo(demo.value.demoId);
  ElMessage.success('作品已移入回收站');
  router.replace('/my/demos');
}

onMounted(load);
</script>

<style scoped>
.detail-layout {
  display: grid;
  grid-template-columns: 1.02fr 1fr;
  gap: 22px;
  align-items: start;
}

.play-panel {
  position: relative;
  overflow: hidden;
  border-radius: 20px;
  padding: 26px;
  background: linear-gradient(155deg, #1b2145 0%, #12162c 70%);
  border: 1px solid var(--yy-line);
  color: var(--yy-text);
}

.panel-glow {
  position: absolute;
  width: 300px;
  height: 300px;
  right: -80px;
  top: -100px;
  border-radius: 50%;
  background: rgba(108, 92, 231, 0.35);
  filter: blur(70px);
}

.big-cover {
  position: relative;
  aspect-ratio: 1 / 1;
  max-width: 340px;
  margin: 0 auto;
  border-radius: 16px;
  overflow: hidden;
  background: #202542;
  box-shadow: 0 22px 50px rgba(4, 6, 20, 0.5);
  transition: box-shadow 0.3s ease;
}

.big-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.big-cover.breathing {
  animation: cover-breathe 3.2s ease-in-out infinite;
}

@keyframes cover-breathe {
  0%,
  100% {
    box-shadow: 0 22px 50px rgba(4, 6, 20, 0.5), 0 0 0 0 rgba(108, 92, 231, 0.35);
  }
  50% {
    box-shadow: 0 22px 54px rgba(4, 6, 20, 0.55), 0 0 0 10px rgba(108, 92, 231, 0.08);
  }
}

.panel-info {
  position: relative;
  margin-top: 22px;
}

.chips {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.chip {
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 10.5px;
  background: rgba(255, 255, 255, 0.08);
  color: var(--yy-text-2);
}

.chip.private {
  background: rgba(108, 92, 231, 0.35);
  color: #e6e2ff;
}

.chip.danger {
  background: rgba(255, 122, 138, 0.2);
  color: #ffc2c9;
}

.panel-info h1 {
  margin: 0 0 14px;
  font-size: 28px;
  font-weight: 600;
  line-height: 1.3;
  color: #f5f7ff;
}

.source-recruit {
  display: inline-block;
  margin: -4px 0 12px;
  color: var(--yy-text-3);
  font-size: 12px;
}

.source-recruit:hover { color: var(--el-color-primary); }

.author-link {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  text-decoration: none;
  padding: 6px 12px 6px 6px;
  border-radius: 999px;
  border: 1px solid var(--yy-line);
  background: rgba(255, 255, 255, 0.03);
  margin-bottom: 18px;
}

.author-link:hover {
  border-color: rgba(108, 92, 231, 0.6);
  background: rgba(108, 92, 231, 0.1);
}

.author-text {
  display: flex;
  flex-direction: column;
  line-height: 1.3;
}

.author-text strong {
  font-size: 13px;
  color: var(--yy-text);
}

.author-text small {
  font-size: 10.5px;
  color: var(--yy-text-3);
}

.arrow {
  font-size: 12px;
  color: var(--yy-text-3);
}

.play-cta {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 11px 24px;
  border-radius: 999px;
  border: none;
  font-size: 14px;
  font-weight: 500;
  color: #fff;
  cursor: pointer;
  background: linear-gradient(135deg, #7c6cf0, #5b4bd6);
  box-shadow: 0 10px 24px rgba(108, 92, 231, 0.35);
  transition: transform 0.16s ease;
}

.play-cta:hover:not(:disabled) {
  transform: translateY(-1px);
}

.play-cta:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.soft-stats {
  display: flex;
  gap: 18px;
  margin-top: 16px;
  font-size: 11.5px;
  color: var(--yy-text-3);
}

.info-card {
  padding: 22px;
}

.comment-placeholder {
  margin-top: 22px;
  padding: 22px 24px;
  border-radius: 16px;
  border: 1px dashed var(--yy-line);
  background: rgba(255, 255, 255, 0.02);
}

.comment-placeholder h3 {
  margin: 0 0 6px;
  font-size: 15px;
}

.comment-placeholder p {
  margin: 0;
  color: var(--yy-text-3);
  font-size: 13px;
}

.action-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.action-row :deep(.el-button) {
  margin-left: 0;
}

.tag-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 16px;
}

.tag-pill {
  padding: 4px 12px;
  border-radius: 999px;
  border: 1px solid #e4e0fb;
  background: #f5f3ff;
  color: #5b4bd6;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.16s ease;
}

.tag-pill:hover {
  border-color: var(--yy-primary);
  background: #ede9ff;
}

.owner-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 14px;
  flex-wrap: wrap;
}

.block-title {
  margin: 0 0 10px;
  font-size: 14px;
  font-weight: 600;
  color: var(--yy-ink);
}

.desc {
  margin: 0;
  font-size: 14px;
  line-height: 1.9;
  color: var(--yy-ink-2);
  white-space: pre-wrap;
}

.lyrics {
  margin: 0;
  font-family: inherit;
  font-size: 14px;
  line-height: 2;
  color: var(--yy-ink-2);
  white-space: pre-wrap;
}

.meta-grid {
  margin: 0;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px 18px;
}

.meta-grid div {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  font-size: 12px;
}

.meta-grid dt {
  color: var(--yy-ink-3);
}

.meta-grid dd {
  margin: 0;
  color: var(--yy-ink);
  text-align: right;
}

.share-label {
  margin: 0 0 8px;
  font-size: 12.5px;
  color: var(--yy-ink-2);
  font-weight: 500;
}

.active-share .form-hint {
  margin: 8px 0 10px;
}

.create-share {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.playlist-choices {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}

.playlist-choices :deep(.el-radio) {
  width: 100%;
  margin-right: 0;
}

@media (max-width: 900px) {
  .detail-layout {
    grid-template-columns: 1fr;
  }
  .big-cover {
    max-width: 260px;
  }
  .panel-info h1 {
    font-size: 22px;
  }
  .meta-grid {
    grid-template-columns: 1fr;
  }
}
.banned-chip {
  margin-left: 6px;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(245, 108, 108, 0.14);
  color: #f56c6c;
  font-size: 10px;
}
</style>
