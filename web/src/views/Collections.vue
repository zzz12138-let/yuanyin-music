<template>
  <div class="page-wrap">
    <div class="page-heading">
      <div>
        <h1>我的合集</h1>
        <p>把作品按主题整理成作品集。默认私密，只有你同意后才会出现在主页。</p>
      </div>
      <el-button type="primary" round :disabled="quotaUsed >= 10" @click="openCreate">创建合集</el-button>
    </div>

    <el-tabs v-model="tab" class="collection-tabs">
      <el-tab-pane :label="`我的合集（${list.length}）`" name="active" />
      <el-tab-pane :label="`回收站（${trash.length}）`" name="trash" />
    </el-tabs>

    <div v-if="loading" class="section-card"><el-skeleton :rows="4" animated /></div>
    <div v-else-if="tab === 'active' && !list.length" class="section-card empty-card">
      <p>还没有合集。把几首同主题的作品放在一起，让创作有迹可循。</p>
      <el-button type="primary" round @click="openCreate">创建第一个合集</el-button>
    </div>
    <div v-else-if="tab === 'trash' && !trash.length" class="section-card empty-card">
      回收站是空的。删除的合集会在这里保留 30 天。
    </div>
    <div v-else-if="tab === 'trash'" class="collection-grid">
      <article v-for="item in trash" :key="item.collectionId" class="collection-card">
        <div class="collection-cover">
          <img v-if="item.coverUrl" :src="fileUrl(item.coverUrl)" :alt="item.title" />
          <span v-else class="cover-fallback">{{ item.title.slice(0, 1) }}</span>
        </div>
        <div class="collection-body">
          <div class="collection-title-row"><strong>{{ item.title }}</strong><span class="visibility">剩余 {{ item.trashDaysLeft }} 天</span></div>
          <p>{{ item.description || '还没有写简介' }}</p>
          <small>{{ item.itemCount }} 首作品 · 冷静期内占用 1 个创建名额</small>
          <div class="collection-actions">
            <el-button link size="small" type="primary" @click="restore(item)">恢复</el-button>
            <el-button link size="small" type="danger" @click="purge(item)">永久删除</el-button>
          </div>
        </div>
      </article>
    </div>
    <div v-else-if="tab === 'active'" class="collection-grid">
      <article v-for="item in list" :key="item.collectionId" class="collection-card">
        <router-link :to="`/collections/${item.collectionId}`" class="collection-cover">
          <img v-if="item.coverUrl" :src="fileUrl(item.coverUrl)" :alt="item.title" />
          <span v-else class="cover-fallback">{{ item.title.slice(0, 1) }}</span>
        </router-link>
        <div class="collection-body">
          <div class="collection-title-row">
            <router-link :to="`/collections/${item.collectionId}`">{{ item.title }}</router-link>
            <span class="visibility">{{ item.isPublic ? '公开' : '私密' }}</span>
          </div>
          <p>{{ item.description || '还没有写简介' }}</p>
          <small>{{ item.itemCount }} 首作品</small>
          <div class="collection-actions">
            <el-button link size="small" @click="openEdit(item)">编辑</el-button>
            <el-button link size="small" @click="togglePublic(item)">{{ item.isPublic ? '设为私密' : '设为公开' }}</el-button>
            <el-button link size="small" type="danger" @click="remove(item)">删除</el-button>
          </div>
        </div>
      </article>
    </div>

    <el-dialog v-model="dialogVisible" :title="editing ? '编辑合集' : '创建合集'" width="460px">
      <el-form label-position="top">
        <el-form-item label="标题">
          <el-input v-model="form.title" maxlength="50" show-word-limit placeholder="例如：深夜写作背景音" />
        </el-form-item>
        <el-form-item label="简介">
          <el-input v-model="form.description" type="textarea" :rows="3" maxlength="200" show-word-limit placeholder="这个合集想收什么？" />
        </el-form-item>
        <el-form-item label="封面（可选）">
          <ImageUploader v-model="form.coverPaths" :initial-previews="form.coverPreview" :max="1" />
        </el-form-item>
        <el-form-item label="公开">
          <el-switch v-model="form.isPublic" active-text="公开" inactive-text="私密" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  createCollection,
  deleteCollection,
  getMyCollections,
  getTrashCollections,
  permanentlyDeleteCollection,
  restoreCollection,
  updateCollection,
} from '@/api/collection';
import { fileUrl } from '@/utils/media';
import ImageUploader from '@/components/ImageUploader.vue';

const list = ref([]);
const trash = ref([]);
const tab = ref('active');
const loading = ref(true);
const quotaUsed = computed(() => list.value.length + trash.value.length);
const dialogVisible = ref(false);
const editing = ref(null);
const saving = ref(false);
const form = reactive({ title: '', description: '', isPublic: false, coverPaths: [], coverPreview: [] });

async function load() {
  loading.value = true;
  try {
    const [data, trashData] = await Promise.all([getMyCollections(), getTrashCollections()]);
    list.value = data.list;
    trash.value = trashData.list;
  } finally {
    loading.value = false;
  }
}

function openCreate() {
  if (quotaUsed.value >= 10) {
    ElMessage.warning('最多创建 10 个合集；回收站中的合集会占用名额，可先永久删除');
    return;
  }
  editing.value = null;
  Object.assign(form, { title: '', description: '', isPublic: false, coverPaths: [], coverPreview: [] });
  dialogVisible.value = true;
}

function openEdit(item) {
  editing.value = item;
  Object.assign(form, {
    title: item.title,
    description: item.description,
    isPublic: item.isPublic,
    coverPaths: item.coverPath ? [item.coverPath] : [],
    coverPreview: item.coverUrl ? [fileUrl(item.coverUrl)] : [],
  });
  dialogVisible.value = true;
}

async function save() {
  if (!form.title.trim()) {
    ElMessage.warning('给合集起个名字吧');
    return;
  }
  saving.value = true;
  try {
    const payload = {
      title: form.title,
      description: form.description,
      isPublic: form.isPublic,
      coverUrl: form.coverPaths[0] || null,
    };
    if (editing.value) await updateCollection(editing.value.collectionId, payload);
    else await createCollection(payload);
    ElMessage.success(editing.value ? '合集已更新' : '合集已创建');
    dialogVisible.value = false;
    await load();
  } finally {
    saving.value = false;
  }
}

async function togglePublic(item) {
  await updateCollection(item.collectionId, {
    title: item.title,
    description: item.description,
    isPublic: !item.isPublic,
  });
  ElMessage.success(item.isPublic ? '已设为私密' : '已设为公开');
  await load();
}

async function remove(item) {
  try {
    await ElMessageBox.confirm('合集将移入回收站并保留 30 天，期间占用 1 个创建名额；里面的作品不会被删除。确定删除吗？', '删除合集', { type: 'warning' });
  } catch {
    return;
  }
  await deleteCollection(item.collectionId);
  ElMessage.success('合集已移入回收站');
  await load();
}

async function restore(item) {
  await restoreCollection(item.collectionId);
  ElMessage.success('合集已恢复');
  tab.value = 'active';
  await load();
}

async function purge(item) {
  try {
    await ElMessageBox.confirm('永久删除后不可恢复，创建名额会立即释放；作品本身不受影响。确定继续吗？', '永久删除合集', {
      type: 'error',
      confirmButtonText: '永久删除',
    });
  } catch {
    return;
  }
  await permanentlyDeleteCollection(item.collectionId);
  ElMessage.success('合集已永久删除');
  await load();
}

onMounted(load);
</script>

<style scoped>
.collection-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 16px;
}

.collection-card {
  border: 1px solid var(--yy-line);
  border-radius: 16px;
  background: var(--yy-bg-soft);
  overflow: hidden;
}

.collection-cover {
  display: flex;
  align-items: center;
  justify-content: center;
  aspect-ratio: 16 / 9;
  background: linear-gradient(135deg, rgba(167, 139, 250, 0.18), rgba(80, 70, 140, 0.2));
}

.collection-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.cover-fallback {
  color: var(--yy-text-2);
  font-size: 34px;
}

.collection-body {
  padding: 13px 15px 15px;
}

.collection-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.collection-title-row a {
  color: var(--yy-text);
  font-weight: 500;
}

.visibility {
  color: var(--yy-text-3);
  font-size: 11px;
}

.collection-body p {
  margin: 7px 0;
  color: var(--yy-text-2);
  font-size: 13px;
  min-height: 38px;
}

.collection-body small {
  color: var(--yy-text-3);
  font-size: 11px;
}

.collection-actions {
  display: flex;
  gap: 8px;
  margin-top: 10px;
  flex-wrap: wrap;
}
</style>
