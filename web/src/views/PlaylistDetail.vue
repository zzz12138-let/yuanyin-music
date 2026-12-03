<template>
  <div>
    <div v-if="loading" class="section-card">
      <el-skeleton :rows="7" animated />
    </div>

    <template v-else-if="playlist">
      <div class="playlist-hero">
        <div class="hero-cover">
          <img :src="fileUrl(playlist.coverUrl)" alt="歌单封面" />
        </div>
        <div class="hero-meta">
          <span class="eyebrow">PLAYLIST · {{ playlist.isPublic ? '公开歌单' : '私密歌单' }}</span>
          <h2>{{ playlist.title }}</h2>
          <p class="desc">{{ playlist.description || '这个歌单还没有简介。' }}</p>
          <div class="meta-line">
            <span>{{ playlist.author?.nickname || '已注销用户' }}</span>
            <span>{{ playlist.itemCount ?? playlist.items.length }} 首</span>
            <span>{{ playlist.collectCount }} 收藏</span>
          </div>
          <div class="hero-actions">
            <el-button type="primary" round size="large" :disabled="!availableItems.length" @click="playAll">
              <el-icon><VideoPlay /></el-icon>播放全部
            </el-button>
            <el-button
              v-if="!playlist.isOwner"
              round
              size="large"
              :type="playlist.isCollected ? 'warning' : 'default'"
              @click="collect"
            >
              <el-icon><Star /></el-icon>{{ playlist.isCollected ? '已收藏' : '收藏歌单' }}
            </el-button>
            <el-button v-if="!playlist.isOwner" round size="large" plain type="danger" @click="reportVisible = true">举报歌单</el-button>
            <el-button v-if="playlist.isOwner" round size="large" @click="openAdd">
              <el-icon><Plus /></el-icon>添加作品
            </el-button>
            <el-button v-if="playlist.isOwner" round size="large" type="danger" plain @click="removePlaylistHandler">
              <el-icon><Delete /></el-icon>删除歌单
            </el-button>
          </div>
        </div>
      </div>

      <el-dialog v-model="reportVisible" title="举报歌单" width="440px">
        <el-select v-model="reportReason" placeholder="选择违规类型" style="width: 100%">
          <el-option v-for="item in REPORT_REASONS" :key="item" :label="item" :value="item" />
        </el-select>
        <el-input v-model="reportDescription" type="textarea" :rows="3" maxlength="300" show-word-limit placeholder="补充说明（选填）" style="margin-top: 14px" />
        <template #footer>
          <el-button @click="reportVisible = false">取消</el-button>
          <el-button type="primary" :loading="reporting" @click="submitReport">提交举报</el-button>
        </template>
      </el-dialog>

      <div class="section-card">
        <div class="list-header">
          <h3 class="block-title">曲目</h3>
          <span class="form-hint">共 {{ playlist.items.length }} 首，失效作品会灰显保留</span>
        </div>

        <div v-if="!playlist.items.length" class="empty-block">
          <el-icon><Headset /></el-icon>
          <p>歌单里还没有作品</p>
          <el-button v-if="playlist.isOwner" type="primary" round size="small" style="margin-top: 12px" @click="openAdd">
            添加作品
          </el-button>
        </div>

        <div v-else class="track-list">
          <div
            v-for="(item, index) in playlist.items"
            :key="item.demoId"
            class="track-row"
            :class="{ unavailable: !item.isAvailable, active: player.current?.demoId === item.demoId }"
          >
            <span class="index">{{ index + 1 }}</span>
            <img :src="fileUrl(item.coverUrl)" alt="歌单封面" class="row-cover" />
            <div class="row-info" role="button" tabindex="0" @click="playOne(item)" @keydown.enter="playOne(item)" @keydown.space.prevent="playOne(item)">
              <div class="row-title text-ellipsis">
                {{ item.title }}
                <span v-if="!item.isAvailable" class="badge">已失效</span>
              </div>
              <div class="row-sub">{{ item.author?.nickname || '已注销用户' }} · {{ item.categoryLabel }}</div>
            </div>
            <span class="row-duration">{{ formatDuration(item.duration) }}</span>

            <div class="row-actions">
              <template v-if="playlist.isOwner">
                <el-button link size="small" :disabled="index === 0" @click="move(index, -1)">
                  <el-icon><Top /></el-icon>
                </el-button>
                <el-button link size="small" :disabled="index === playlist.items.length - 1" @click="move(index, 1)">
                  <el-icon><Bottom /></el-icon>
                </el-button>
                <el-button link size="small" type="danger" @click="removeItem(item)">移除</el-button>
              </template>
              <el-button link size="small" :disabled="!item.isAvailable" @click="playOne(item)">
                <el-icon><VideoPlay /></el-icon>
              </el-button>
            </div>
          </div>
        </div>
      </div>

      <el-dialog v-model="addVisible" title="添加作品到歌单" width="560px">
        <div v-if="addLoading" class="add-loading"><el-skeleton :rows="4" animated /></div>
        <div v-else-if="!candidates.length" class="empty-block" style="padding: 34px 12px">
          <p>没有可添加的作品</p>
        </div>
        <div v-else class="candidate-list">
          <label v-for="demo in candidates" :key="demo.demoId" class="candidate-item">
            <el-checkbox :model-value="selected.includes(demo.demoId)" @change="(v) => toggleSelect(demo.demoId, v)" />
            <img :src="fileUrl(demo.coverUrl)" alt="歌单封面" />
            <div class="candidate-info">
              <div class="text-ellipsis">{{ demo.title }}</div>
              <small>{{ demo.categoryLabel }} · {{ formatDuration(demo.duration) }}</small>
            </div>
          </label>
        </div>
        <template #footer>
          <el-button @click="addVisible = false">取消</el-button>
          <el-button type="primary" :loading="adding" :disabled="!selected.length" @click="addSelected">
            添加 {{ selected.length }} 首
          </el-button>
        </template>
      </el-dialog>
    </template>

    <EmptyState v-else icon="Warning" title="歌单不存在或无权访问" description="它可能已被删除，或是他人的私密歌单">
      <el-button type="primary" round @click="$router.push('/my/playlists')">返回歌单列表</el-button>
    </EmptyState>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { createReport } from '@/api/report';
import EmptyState from '@/components/EmptyState.vue';
import {
  addPlaylistItem,
  getPlaylist,
  removePlaylist,
  removePlaylistItem,
  reorderPlaylist,
  togglePlaylistCollect,
} from '@/api/playlist';
import { listMine } from '@/api/demo';
import { usePlayerStore } from '@/store/player';
import { fileUrl } from '@/utils/media';
import { formatDuration } from '@/utils/format';

const route = useRoute();
const router = useRouter();
const player = usePlayerStore();

const playlist = ref(null);
const reportVisible = ref(false);
const reportReason = ref('');
const reportDescription = ref('');
const reporting = ref(false);
const REPORT_REASONS = ['色情低俗', '抄袭侵权', '人身攻击', '违法违规', '垃圾广告', '其他'];
const loading = ref(true);
const addVisible = ref(false);
const addLoading = ref(false);
const adding = ref(false);
const candidates = ref([]);
const selected = ref([]);

const availableItems = computed(() => (playlist.value?.items || []).filter((item) => item.isAvailable));

async function load() {
  loading.value = true;
  try {
    playlist.value = await getPlaylist(route.params.id);
  } catch {
    playlist.value = null;
  } finally {
    loading.value = false;
  }
}

function playOne(item) {
  if (!item.isAvailable) return;
  player.playDemo(item);
  ElMessage.success(`已加入播放队列：${item.title}`);
}

function playAll() {
  player.playAll(availableItems.value);
  ElMessage.success(`已开始播放 ${availableItems.value.length} 首作品`);
}

async function collect() {
  const result = await togglePlaylistCollect(playlist.value.playlistId);
  playlist.value.isCollected = result.collected;
  playlist.value.collectCount = result.collectCount;
}

async function openAdd() {
  addVisible.value = true;
  addLoading.value = true;
  selected.value = [];
  try {
    const data = await listMine({ page: 1, pageSize: 50 });
    const existing = new Set(playlist.value.items.map((item) => item.demoId));
    candidates.value = data.list.filter((item) => !existing.has(item.demoId));
  } catch {
    candidates.value = [];
  } finally {
    addLoading.value = false;
  }
}

function toggleSelect(demoId, checked) {
  if (checked) selected.value = [...selected.value, demoId];
  else selected.value = selected.value.filter((id) => id !== demoId);
}

async function addSelected() {
  adding.value = true;
  try {
    for (const demoId of selected.value) {
      await addPlaylistItem(playlist.value.playlistId, demoId);
    }
    ElMessage.success('已添加到歌单');
    addVisible.value = false;
    load();
  } catch {
    /* 已提示 */
  } finally {
    adding.value = false;
  }
}

async function removeItem(item) {
  await removePlaylistItem(playlist.value.playlistId, item.demoId);
  ElMessage.success('已从歌单移除');
  load();
}

async function move(index, direction) {
  const target = index + direction;
  if (target < 0 || target >= playlist.value.items.length) return;
  const items = [...playlist.value.items];
  const [moved] = items.splice(index, 1);
  items.splice(target, 0, moved);
  playlist.value.items = items;
  try {
    await reorderPlaylist(
      playlist.value.playlistId,
      items.map((item) => item.demoId)
    );
    ElMessage.success('排序已保存');
  } catch {
    load();
  }
}

async function removePlaylistHandler() {
  try {
    await ElMessageBox.confirm(
      `删除歌单《${playlist.value.title}》后会进入 30 天冷静期。确定删除吗？`,
      '删除歌单',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
    );
  } catch {
    return;
  }
  await removePlaylist(playlist.value.playlistId);
  ElMessage.success('歌单已删除');
  router.replace('/my/playlists');
}

async function submitReport() {
  if (!reportReason.value) {
    ElMessage.warning('先选择违规类型');
    return;
  }
  reporting.value = true;
  try {
    await createReport({
      targetType: 3,
      targetId: playlist.value.playlistId,
      reason: reportReason.value,
      description: reportDescription.value.trim(),
    });
    ElMessage.success('收到你的反馈');
    reportVisible.value = false;
  } finally {
    reporting.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.playlist-hero {
  display: grid;
  grid-template-columns: 240px 1fr;
  gap: 28px;
  padding: 24px;
  border-radius: 20px;
  border: 1px solid var(--yy-line);
  background:
    radial-gradient(circle at 10% 10%, rgba(110, 130, 180, 0.16), transparent 45%),
    linear-gradient(160deg, rgba(255, 255, 255, 0.04), rgba(255, 255, 255, 0.012));
  margin-bottom: 22px;
}

.hero-cover {
  aspect-ratio: 1 / 1;
  border-radius: 16px;
  overflow: hidden;
  background: #221f27;
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.4);
}

.hero-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.eyebrow {
  font-size: 10px;
  letter-spacing: 2px;
  color: var(--yy-text-3);
}

.hero-meta h2 {
  margin: 8px 0 10px;
  font-size: 28px;
  font-weight: 600;
}

.desc {
  margin: 0 0 14px;
  color: var(--yy-text-2);
  font-size: 13px;
  line-height: 1.8;
}

.meta-line {
  display: flex;
  gap: 16px;
  font-size: 11.5px;
  color: var(--yy-text-3);
  margin-bottom: 20px;
}

.hero-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.list-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.block-title {
  margin: 0 0 12px;
  font-size: 14px;
  font-weight: 600;
}

.track-list {
  display: flex;
  flex-direction: column;
}

.track-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 10px;
  border-radius: 10px;
}

.track-row:hover {
  background: #f7f8fd;
}

.track-row.active {
  background: var(--yy-primary-soft);
}

.track-row.unavailable {
  opacity: 0.45;
}

.index {
  width: 22px;
  text-align: center;
  font-size: 11px;
  color: var(--yy-text-3);
}

.row-cover {
  width: 42px;
  height: 42px;
  border-radius: 8px;
  object-fit: cover;
  background: #221f27;
}

.row-info {
  flex: 1;
  min-width: 0;
  cursor: pointer;
}

.row-title {
  font-size: 13px;
  font-weight: 500;
}

.badge {
  font-size: 10px;
  color: var(--yy-danger);
  border: 1px solid rgba(217, 105, 92, 0.4);
  padding: 1px 5px;
  border-radius: 4px;
  margin-left: 6px;
}

.row-sub {
  font-size: 10.5px;
  color: var(--yy-text-3);
  margin-top: 2px;
}

.row-duration {
  font-size: 10.5px;
  color: var(--yy-text-3);
  font-variant-numeric: tabular-nums;
}

.row-actions {
  display: flex;
  align-items: center;
  gap: 2px;
}

.candidate-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 380px;
  overflow-y: auto;
}

.candidate-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px;
  border-radius: 10px;
  cursor: pointer;
}

.candidate-item:hover {
  background: #f7f8fd;
}

.candidate-item img {
  width: 38px;
  height: 38px;
  border-radius: 7px;
  object-fit: cover;
}

.candidate-info {
  flex: 1;
  min-width: 0;
  font-size: 12.5px;
}

.candidate-info small {
  color: var(--yy-text-3);
  font-size: 10.5px;
}

@media (max-width: 760px) {
  .playlist-hero {
    grid-template-columns: 1fr;
  }
  .hero-cover {
    max-width: 200px;
  }
  .row-duration {
    display: none;
  }
}
</style>
