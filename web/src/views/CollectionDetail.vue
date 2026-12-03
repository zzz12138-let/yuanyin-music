<template>
  <div class="page-wrap">
    <div v-if="loading" class="section-card"><el-skeleton :rows="5" animated /></div>
    <div v-else-if="error" class="section-card empty-card">{{ error }}</div>
    <template v-else-if="collection">
      <div class="collection-head">
        <div class="head-cover">
          <img v-if="collection.coverUrl" :src="fileUrl(collection.coverUrl)" alt="合集封面或作品封面" />
          <span v-else>{{ collection.title.slice(0, 1) }}</span>
        </div>
        <div class="head-main">
          <div class="head-title">
            <h1>{{ collection.title }}</h1>
            <span class="visibility">{{ collection.isPublic ? '公开合集' : '私密合集' }}</span>
          </div>
          <p>{{ collection.description || '这个合集还没有简介。' }}</p>
          <small>
            由 <router-link :to="`/creator/${collection.userId}`">{{ collection.author?.nickname || '创作者' }}</router-link> 整理 ·
            {{ collection.itemCount }} 首作品
          </small>
        </div>
        <div class="head-actions">
          <el-button type="primary" round :disabled="!availableItems.length" @click="playAll">播放全部</el-button>
          <template v-if="collection.isOwner">
            <el-button round @click="openAdd">添加作品</el-button>
            <el-button round @click="openEdit">编辑合集</el-button>
            <el-button v-if="!collection.isPublic" round @click="openShare">分享</el-button>
          </template>
        </div>
      </div>

      <div v-if="!items.length" class="section-card empty-card">
        <p>合集还是空的。挑几首自己的公开作品放进来吧。</p>
        <el-button v-if="collection.isOwner" type="primary" round @click="openAdd">添加第一首作品</el-button>
      </div>
      <div v-else class="item-list">
        <article v-for="(item, index) in items" :key="item.demoId" class="item-card" :class="{ unavailable: !item.available }">
          <div class="item-cover">
            <img v-if="item.coverUrl" :src="fileUrl(item.coverUrl)" alt="合集封面或作品封面" />
            <span v-else>♪</span>
          </div>
          <div class="item-main">
            <router-link :to="item.available ? `/demo/${item.demoId}` : ''" class="item-title">{{ item.title }}</router-link>
            <small>{{ item.available ? '公开作品' : '作品已失效或设为私密' }}</small>
          </div>
          <el-button size="small" round :disabled="!item.available" @click="play(item)">播放</el-button>
          <div v-if="collection.isOwner" class="item-actions">
            <el-button link size="small" :disabled="index === 0" @click="move(index, -1)">上移</el-button>
            <el-button link size="small" :disabled="index === items.length - 1" @click="move(index, 1)">下移</el-button>
            <el-button link size="small" type="danger" @click="removeItem(item)">移除</el-button>
          </div>
        </article>
      </div>

      <el-dialog v-model="editVisible" title="编辑合集" width="460px">
        <el-form label-position="top">
          <el-form-item label="标题"><el-input v-model="form.title" maxlength="50" show-word-limit /></el-form-item>
          <el-form-item label="简介">
            <el-input v-model="form.description" type="textarea" :rows="3" maxlength="200" show-word-limit />
          </el-form-item>
          <el-form-item label="封面（可选）">
            <ImageUploader v-model="form.coverPaths" :initial-previews="form.coverPreview" :max="1" />
          </el-form-item>
          <el-form-item label="公开"><el-switch v-model="form.isPublic" active-text="公开" inactive-text="私密" /></el-form-item>
        </el-form>
        <template #footer>
          <el-button @click="editVisible = false">取消</el-button>
          <el-button type="primary" :loading="saving" @click="saveCollection">保存</el-button>
        </template>
      </el-dialog>

      <el-dialog v-model="shareVisible" title="分享私密合集" width="460px">
        <p class="muted">仅登录用户可通过链接查看和播放，不能编辑或添加作品。合集改为公开、删除或进入回收站后链接自动失效。</p>
        <el-select v-model="shareDays" style="width: 100%; margin: 12px 0">
          <el-option label="1 天" :value="1" />
          <el-option label="7 天" :value="7" />
          <el-option label="30 天" :value="30" />
          <el-option label="永久" :value="0" />
        </el-select>
        <div v-if="shareInfo?.sharePath" class="share-link">
          <el-input :model-value="shareUrl" readonly />
          <el-button size="small" @click="copyShare">复制</el-button>
        </div>
        <p v-if="shareInfo?.expiresAt" class="form-hint">有效期至 {{ formatDateTime(shareInfo.expiresAt) }}</p>
        <template #footer>
          <el-button v-if="shareInfo?.sharePath" type="danger" plain :loading="shareLoading" @click="revokeShare">撤销分享</el-button>
          <el-button @click="shareVisible = false">关闭</el-button>
          <el-button type="primary" :loading="shareLoading" @click="createShare">{{ shareInfo?.sharePath ? '重新生成' : '生成链接' }}</el-button>
        </template>
      </el-dialog>

      <el-dialog v-model="addVisible" title="添加我的公开作品" width="560px">
        <el-input v-model="demoKeyword" placeholder="搜索作品标题" clearable />
        <div class="picker-list">
          <button v-for="demo in filteredDemos" :key="demo.demoId" type="button" @click="addItem(demo)">
            <img v-if="demo.coverUrl" :src="fileUrl(demo.coverUrl)" alt="合集封面或作品封面" />
            <span>{{ demo.title }}</span>
          </button>
          <p v-if="!filteredDemos.length" class="muted">没有可添加的公开作品</p>
        </div>
      </el-dialog>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  addCollectionItem,
  createCollectionShare,
  getCollection,
  getCollectionShare,
  getSharedCollection,
  revokeCollectionShare,
  orderCollection,
  removeCollectionItem,
  updateCollection,
} from '@/api/collection';
import { getDemo, listMine } from '@/api/demo';
import { usePlayerStore } from '@/store/player';
import { fileUrl } from '@/utils/media';
import { appUrl } from '@/utils/appUrl';
import { formatDateTime } from '@/utils/format';
import ImageUploader from '@/components/ImageUploader.vue';

const route = useRoute();
const player = usePlayerStore();
const collection = ref(null);
const items = ref([]);
const loading = ref(true);
const error = ref('');
const editVisible = ref(false);
const addVisible = ref(false);
const saving = ref(false);
const myDemos = ref([]);
const demoKeyword = ref('');
const form = reactive({ title: '', description: '', isPublic: false, coverPaths: [], coverPreview: [] });
const shareVisible = ref(false);
const shareDays = ref(7);
const shareInfo = ref(null);
const shareLoading = ref(false);

const availableItems = computed(() => items.value.filter((item) => item.available && item.audioUrl));
const shareUrl = computed(() => (shareInfo.value?.sharePath ? appUrl(shareInfo.value.sharePath) : ''));

const filteredDemos = computed(() => {
  const used = new Set(items.value.map((item) => item.demoId));
  const keyword = demoKeyword.value.trim().toLowerCase();
  return myDemos.value.filter((demo) => !used.has(demo.demoId) && (!keyword || demo.title.toLowerCase().includes(keyword)));
});

async function load() {
  loading.value = true;
  try {
    const data = route.params.key ? await getSharedCollection(route.params.key) : await getCollection(route.params.id);
    collection.value = data;
    items.value = data.items;
  } catch (err) {
    error.value = err?.message || (route.params.key ? '该分享链接已失效' : '合集不存在或仅作者本人可见');
  } finally {
    loading.value = false;
  }
}

function openEdit() {
  Object.assign(form, {
    title: collection.value.title,
    description: collection.value.description,
    isPublic: collection.value.isPublic,
    coverPaths: collection.value.coverPath ? [collection.value.coverPath] : [],
    coverPreview: collection.value.coverUrl ? [fileUrl(collection.value.coverUrl)] : [],
  });
  editVisible.value = true;
}

async function saveCollection() {
  if (!form.title.trim()) {
    ElMessage.warning('给合集起个名字吧');
    return;
  }
  saving.value = true;
  try {
    await updateCollection(collection.value.collectionId, {
      title: form.title,
      description: form.description,
      isPublic: form.isPublic,
      coverUrl: form.coverPaths[0] || null,
    });
    ElMessage.success('合集已更新');
    editVisible.value = false;
    await load();
  } finally {
    saving.value = false;
  }
}

async function openAdd() {
  addVisible.value = true;
  if (!myDemos.value.length) {
    const data = await listMine({ page: 1, pageSize: 100 });
    myDemos.value = (data.list || []).filter((demo) => demo.isPublic !== false);
  }
}

async function addItem(demo) {
  await addCollectionItem(collection.value.collectionId, demo.demoId);
  ElMessage.success('已加入合集');
  addVisible.value = false;
  await load();
}

async function removeItem(item) {
  try {
    await ElMessageBox.confirm('只会从合集移除，不会删除作品。', '移除作品', { type: 'warning' });
  } catch {
    return;
  }
  await removeCollectionItem(collection.value.collectionId, item.demoId);
  ElMessage.success('已移出合集');
  await load();
}

async function move(index, delta) {
  const next = [...items.value];
  const target = index + delta;
  [next[index], next[target]] = [next[target], next[index]];
  items.value = next;
  await orderCollection(collection.value.collectionId, next.map((item) => item.demoId));
}

async function play(item) {
  if (!item.available) return;
  if (player.current?.demoId === item.demoId) {
    player.toggle();
    return;
  }
  const demo = await getDemo(item.demoId);
  player.playDemo(demo);
}

function playAll() {
  if (!availableItems.value.length) return;
  player.playAll(
    availableItems.value.map((item) => ({
      ...item,
      author: collection.value.author,
    }))
  );
}

async function openShare() {
  shareVisible.value = true;
  shareInfo.value = null;
  shareLoading.value = true;
  try {
    shareInfo.value = await getCollectionShare(collection.value.collectionId);
  } finally {
    shareLoading.value = false;
  }
}

async function createShare() {
  shareLoading.value = true;
  try {
    const data = await createCollectionShare(collection.value.collectionId, shareDays.value);
    shareInfo.value = data;
    ElMessage.success('分享链接已生成');
  } finally {
    shareLoading.value = false;
  }
}

async function copyShare() {
  if (!shareUrl.value) return;
  await navigator.clipboard.writeText(shareUrl.value);
  ElMessage.success('链接已复制');
}

async function revokeShare() {
  await revokeCollectionShare(collection.value.collectionId);
  shareInfo.value = null;
  ElMessage.success('分享链接已撤销');
}

onMounted(load);
</script>

<style scoped>
.collection-head {
  display: flex;
  gap: 20px;
  align-items: flex-start;
  padding: 22px;
  border-radius: 18px;
  background: var(--yy-bg-soft);
  border: 1px solid var(--yy-line);
}

.head-cover {
  width: 140px;
  aspect-ratio: 1;
  border-radius: 14px;
  overflow: hidden;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, rgba(167, 139, 250, 0.2), rgba(80, 70, 140, 0.24));
  color: var(--yy-text-2);
  font-size: 36px;
}

.head-cover img { width: 100%; height: 100%; object-fit: cover; }
.head-main { flex: 1; }
.head-title { display: flex; align-items: center; gap: 10px; }
.head-title h1 { margin: 0; font-size: 24px; }
.head-main p { color: var(--yy-text-2); line-height: 1.7; }
.head-main small { color: var(--yy-text-3); }
.visibility { color: var(--yy-text-3); font-size: 11px; }
.head-actions { display: flex; gap: 8px; flex-wrap: wrap; }

.item-list { display: flex; flex-direction: column; gap: 10px; margin-top: 16px; }
.item-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 14px;
  border-radius: 13px;
  border: 1px solid var(--yy-line);
  background: var(--yy-bg-soft);
}
.item-card.unavailable { opacity: 0.55; }
.item-cover {
  width: 48px; height: 48px; border-radius: 9px; overflow: hidden; flex: none;
  display: flex; align-items: center; justify-content: center; background: rgba(167, 139, 250, 0.14); color: var(--yy-text-2);
}
.item-cover img { width: 100%; height: 100%; object-fit: cover; }
.item-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.item-title { color: var(--yy-text); font-weight: 500; }
.item-main small { color: var(--yy-text-3); font-size: 11px; }
.item-actions { display: flex; gap: 4px; }
.picker-list { margin-top: 12px; display: flex; flex-direction: column; gap: 8px; max-height: 360px; overflow: auto; }
.picker-list button {
  display: flex; align-items: center; gap: 10px; padding: 8px; border: 1px solid var(--yy-line);
  border-radius: 10px; background: transparent; color: var(--yy-text); cursor: pointer; text-align: left;
}
.picker-list button img { width: 40px; height: 40px; border-radius: 7px; object-fit: cover; }

@media (max-width: 768px) {
  .collection-head { flex-wrap: wrap; }
  .head-cover { width: 100%; aspect-ratio: 16 / 9; }
  .item-card { flex-wrap: wrap; }
}
</style>
