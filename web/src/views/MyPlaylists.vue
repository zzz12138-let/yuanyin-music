<template>
  <div>
    <div class="page-heading">
      <div>
        <h2>歌单</h2>
        <p>把喜欢的作品收进歌单，也可以发现其他创作者的公开歌单。</p>
      </div>
      <el-button type="primary" round @click="openCreate">
        <el-icon><Plus /></el-icon>创建歌单
      </el-button>
    </div>

    <div class="tabs-row">
      <button type="button" class="filter-pill" :class="{ active: scope === 'mine' }" @click="switchScope('mine')">
        我的歌单
      </button>
      <button type="button" class="filter-pill" :class="{ active: scope === 'public' }" @click="switchScope('public')">
        发现歌单
      </button>
    </div>

    <div v-if="loading" class="playlist-grid">
      <div v-for="n in 4" :key="n" class="section-card">
        <el-skeleton animated>
          <template #template>
            <el-skeleton-item variant="image" style="width: 100%; aspect-ratio: 1 / 1; border-radius: 12px" />
            <el-skeleton-item variant="h3" style="width: 60%; margin-top: 10px" />
          </template>
        </el-skeleton>
      </div>
    </div>

    <template v-else>
      <div v-if="list.length" class="playlist-grid">
        <div
          v-for="item in list"
          :key="item.playlistId"
          class="playlist-card"
          role="link"
          tabindex="0"
          @click="goDetail(item)"
          @keydown.enter="goDetail(item)"
          @keydown.space.prevent="goDetail(item)"
        >
          <div class="playlist-cover">
            <img :src="fileUrl(item.coverUrl)" alt="歌单封面" />
            <span class="count-chip">{{ item.itemCount ?? 0 }} 首</span>
            <span v-if="!item.isPublic" class="private-chip">私密</span>
          </div>
          <div class="playlist-info">
            <h3 class="text-ellipsis">{{ item.title }}</h3>
            <p class="text-ellipsis">{{ item.description || '暂无简介' }}</p>
            <div class="playlist-meta">
              <span>{{ item.author?.nickname || '已注销用户' }}</span>
              <span>{{ item.collectCount }} 收藏</span>
            </div>
          </div>
          <button v-if="scope === 'mine'" class="delete-btn" type="button" @click.stop="remove(item)">
            <el-icon><Delete /></el-icon>
          </button>
        </div>
      </div>

      <EmptyState
        v-else
        icon="Collection"
        :title="scope === 'mine' ? '创建你的第一个歌单，收藏喜欢的旋律' : '暂时没有其他公开歌单'"
        :description="scope === 'mine' ? '创建一个歌单，把喜欢的作品收纳起来' : '等更多创作者分享他们的歌单'"
      >
        <el-button v-if="scope === 'mine'" type="primary" round @click="openCreate">创建歌单</el-button>
      </EmptyState>

      <div v-if="scope === 'public' && total > pageSize" class="pagination-bar">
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

    <el-dialog v-model="createVisible" title="创建歌单" width="440px">
      <el-form ref="formRef" :model="form" :rules="rules" label-position="top">
        <el-form-item label="歌单标题" prop="title">
          <el-input v-model="form.title" maxlength="100" placeholder="例如：深夜写歌循环" />
        </el-form-item>
        <el-form-item label="简介">
          <el-input v-model="form.description" type="textarea" :rows="3" maxlength="500" placeholder="这个歌单适合什么时候听？" />
        </el-form-item>
        <el-form-item label="公开歌单">
          <el-switch v-model="form.isPublic" :active-value="1" :inactive-value="0" />
          <span class="form-hint" style="margin-left: 10px">公开后会出现在「发现歌单」，默认保持私密</span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="create">创建</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import EmptyState from '@/components/EmptyState.vue';
import { createPlaylist, listPlaylists, removePlaylist } from '@/api/playlist';
import { fileUrl } from '@/utils/media';

const router = useRouter();
const scope = ref('mine');
const list = ref([]);
const loading = ref(true);
const total = ref(0);
const page = ref(1);
const pageSize = 10;

const createVisible = ref(false);
const creating = ref(false);
const formRef = ref(null);
const form = reactive({ title: '', description: '', isPublic: 0 });
const rules = {
  title: [{ required: true, message: '请输入歌单标题', trigger: 'blur' }],
};

async function load() {
  loading.value = true;
  try {
    const data = await listPlaylists(
      scope.value === 'mine' ? { scope: 'mine' } : { scope: 'public', page: page.value, pageSize }
    );
    list.value = data.list;
    total.value = data.total;
  } catch {
    list.value = [];
  } finally {
    loading.value = false;
  }
}

function switchScope(value) {
  if (scope.value === value) return;
  scope.value = value;
  page.value = 1;
  load();
}

function onPageChange(value) {
  page.value = value;
  load();
}

function goDetail(item) {
  router.push(`/playlist/${item.playlistId}`);
}

function openCreate() {
  form.title = '';
  form.description = '';
  form.isPublic = 0;
  createVisible.value = true;
}

async function create() {
  if (!formRef.value) return;
  try {
    await formRef.value.validate();
  } catch {
    return;
  }
  creating.value = true;
  try {
    const playlist = await createPlaylist({
      title: form.title.trim(),
      description: form.description.trim(),
      isPublic: form.isPublic,
    });
    ElMessage.success('歌单创建成功');
    createVisible.value = false;
    router.push(`/playlist/${playlist.playlistId}`);
  } catch {
    /* 已提示 */
  } finally {
    creating.value = false;
  }
}

async function remove(item) {
  try {
    await ElMessageBox.confirm(
      `删除歌单《${item.title}》后，30 天内可在后台恢复。确定删除吗？`,
      '删除歌单',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
    );
  } catch {
    return;
  }
  await removePlaylist(item.playlistId);
  ElMessage.success('歌单已删除');
  load();
}

onMounted(load);
</script>

<style scoped>
.tabs-row {
  display: flex;
  gap: 8px;
  margin-bottom: 20px;
}

.filter-pill {
  padding: 7px 16px;
  border-radius: 999px;
  border: 1px solid var(--yy-line);
  background: transparent;
  color: var(--yy-text-2);
  font-size: 12.5px;
  cursor: pointer;
}

.filter-pill.active {
  background: var(--yy-primary-soft);
  border-color: rgba(221, 154, 76, 0.45);
  color: #ffd9a8;
}

.playlist-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 20px;
}

.playlist-card {
  position: relative;
  border-radius: 16px;
  border: 1px solid var(--yy-line);
  background: rgba(255, 255, 255, 0.02);
  overflow: hidden;
  cursor: pointer;
  transition: transform 0.2s ease, border-color 0.2s ease;
}

.playlist-card:hover {
  transform: translateY(-3px);
  border-color: var(--yy-line-strong);
}

.playlist-cover {
  position: relative;
  aspect-ratio: 1 / 1;
  background: #221f27;
}

.playlist-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.count-chip,
.private-chip {
  position: absolute;
  top: 10px;
  padding: 3px 8px;
  border-radius: 999px;
  background: rgba(12, 11, 14, 0.62);
  font-size: 10px;
  color: var(--yy-text-2);
  backdrop-filter: blur(6px);
}

.count-chip {
  right: 10px;
}

.private-chip {
  left: 10px;
  color: #ffd9a8;
}

.playlist-info {
  padding: 12px 14px 15px;
}

.playlist-info h3 {
  margin: 0 0 4px;
  font-size: 14px;
}

.playlist-info p {
  margin: 0 0 8px;
  font-size: 11.5px;
  color: var(--yy-text-3);
}

.playlist-meta {
  display: flex;
  justify-content: space-between;
  font-size: 10.5px;
  color: var(--yy-text-3);
}

.delete-btn {
  position: absolute;
  top: 10px;
  right: 10px;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: none;
  background: rgba(12, 11, 14, 0.65);
  color: var(--yy-text-2);
  cursor: pointer;
  display: grid;
  place-items: center;
  opacity: 0;
  transition: opacity 0.18s ease;
}

.playlist-card:hover .delete-btn {
  opacity: 1;
}

.delete-btn:hover {
  color: var(--yy-danger);
}
</style>
