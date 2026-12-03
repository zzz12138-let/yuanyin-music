<template>
  <div>
    <div class="page-heading">
      <div>
        <h2>作品回收站</h2>
        <p>删除的作品会保留 30 天，超过期限后由系统自动永久清理。</p>
      </div>
      <el-button text @click="$router.push('/my/demos')">返回我的作品</el-button>
    </div>

    <div class="section-card">
      <div v-if="loading" class="skeleton-list">
        <el-skeleton :rows="5" animated />
      </div>

      <div v-else-if="!list.length">
        <EmptyState icon="Delete" title="回收站是空的" description="删除的作品会暂时出现在这里，30 天内可恢复">
          <el-button type="primary" round @click="$router.push('/my/demos')">查看我的作品</el-button>
        </EmptyState>
      </div>

      <div v-else class="recycle-list">
        <div v-for="item in list" :key="item.demoId" class="recycle-item">
          <img :src="fileUrl(item.coverUrl)" alt="作品封面" />
          <div class="recycle-info">
            <div class="recycle-title">{{ item.title }}</div>
            <div class="recycle-meta">
              <span>{{ item.categoryLabel }}</span>
              <span>删除于 {{ formatDateTime(item.deleteTime) }}</span>
            </div>
            <div class="recycle-left">
              <el-icon><Clock /></el-icon>
              {{ item.recycleText }}
            </div>
          </div>
          <div class="recycle-actions">
            <el-button type="primary" plain round size="small" @click="restore(item)">恢复</el-button>
            <el-button type="danger" plain round size="small" @click="purge(item)">永久删除</el-button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import EmptyState from '@/components/EmptyState.vue';
import { listRecycle, purgeDemo, restoreDemo } from '@/api/demo';
import { fileUrl } from '@/utils/media';
import { formatDateTime } from '@/utils/format';

const list = ref([]);
const loading = ref(true);

async function load() {
  loading.value = true;
  try {
    const data = await listRecycle();
    list.value = data.list;
  } catch {
    list.value = [];
  } finally {
    loading.value = false;
  }
}

async function restore(item) {
  await restoreDemo(item.demoId);
  ElMessage.success('作品已恢复');
  load();
}

async function purge(item) {
  try {
    await ElMessageBox.confirm(
      `《${item.title}》将被永久删除，音频与封面文件也会一并清理，且无法恢复。确定继续吗？`,
      '永久删除',
      { confirmButtonText: '永久删除', cancelButtonText: '取消', type: 'error' }
    );
  } catch {
    return;
  }
  await purgeDemo(item.demoId);
  ElMessage.success('作品已永久删除');
  load();
}

onMounted(load);
</script>

<style scoped>
.recycle-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.recycle-item {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px;
  border-radius: 12px;
  border: 1px solid var(--yy-line);
  background: #fafbff;
}

.recycle-item img {
  width: 62px;
  height: 62px;
  border-radius: 10px;
  object-fit: cover;
  filter: grayscale(0.7);
  flex-shrink: 0;
}

.recycle-info {
  flex: 1;
  min-width: 0;
}

.recycle-title {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 4px;
}

.recycle-meta {
  display: flex;
  gap: 14px;
  font-size: 11px;
  color: var(--yy-text-3);
  flex-wrap: wrap;
}

.recycle-left {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
  color: #5b4bd6;
  margin-top: 6px;
}

.recycle-actions {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
}

@media (max-width: 720px) {
  .recycle-item {
    flex-wrap: wrap;
  }
  .recycle-actions {
    width: 100%;
    justify-content: flex-end;
  }
}
</style>
