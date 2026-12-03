<template>
  <div>
    <div class="page-heading">
      <div>
        <h2>我的作品</h2>
        <p>管理已发布的作品，私密作品可通过分享链接给指定的人。</p>
      </div>
      <el-button type="primary" round @click="$router.push('/publish')">
        <el-icon><Plus /></el-icon>发布新作品
      </el-button>
    </div>

    <div class="section-card">
      <el-table :data="list" v-loading="loading" style="width: 100%" empty-text="还没有发布你的第一首 Demo？把你的灵感唱出来吧">
        <el-table-column label="作品" min-width="260">
          <template #default="{ row }">
            <div class="demo-cell">
              <img :src="fileUrl(row.coverUrl)" alt="作品封面" />
              <div class="demo-cell-info">
                <div class="text-ellipsis cell-title">{{ row.title }}</div>
                <small>{{ row.categoryLabel }} · {{ formatDuration(row.duration) }} · {{ formatSize(row.fileSize) }}</small>
              </div>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="可见性" width="150">
          <template #default="{ row }">
            <div class="status-cell">
              <el-switch
                :model-value="row.isPublic"
                :loading="row._switching"
                @change="(value) => togglePublic(row, value)"
              />
              <span :class="row.isPublic ? 'ok' : 'muted'">{{ row.isPublic ? '公开' : '私密' }}</span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="数据" width="150">
          <template #default="{ row }">
            <span class="muted">{{ formatCount(row.playCount) }} 播放 · {{ formatCount(row.collectCount) }} 收藏</span>
          </template>
        </el-table-column>

        <el-table-column label="修改次数" width="110">
          <template #default="{ row }">
            <span :class="{ danger: row.editLeft === 0 }">{{ row.editCount }} / 3</span>
          </template>
        </el-table-column>

        <el-table-column label="发布时间" width="120">
          <template #default="{ row }">{{ formatDate(row.createdAt) }}</template>
        </el-table-column>

        <el-table-column label="操作" width="270" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="play(row)">播放</el-button>
            <el-button link type="primary" @click="$router.push(`/demo/${row.demoId}/edit`)">编辑</el-button>
            <el-button link type="primary" @click="openShare(row)">分享</el-button>
            <el-button link type="danger" @click="remove(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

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
    </div>

    <el-dialog v-model="shareVisible" title="分享作品" width="440px">
      <p class="form-hint" style="margin-top: 0">《{{ shareDemo?.title }}》的分享链接仅登录用户可访问。</p>
      <el-radio-group v-model="expireDays" style="margin: 10px 0">
        <el-radio-button v-for="opt in SHARE_EXPIRE_OPTIONS" :key="opt.value" :value="opt.value">
          {{ opt.label }}
        </el-radio-button>
      </el-radio-group>
      <el-input v-if="shareLink" v-model="shareLink" readonly style="margin-top: 8px">
        <template #append><el-button @click="copyLink">复制</el-button></template>
      </el-input>
      <template #footer>
        <el-button @click="shareVisible = false">关闭</el-button>
        <el-button type="primary" :loading="creatingShare" @click="generateShare">生成链接</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { createShare, listMine, removeDemo, updateDemo, updateDemoStatus } from '@/api/demo';
import { usePlayerStore } from '@/store/player';
import { fileUrl } from '@/utils/media';
import { appUrl } from '@/utils/appUrl';
import { formatCount, formatDate, formatDuration, formatSize } from '@/utils/format';
import { SHARE_EXPIRE_OPTIONS } from '@/utils/constants';

const player = usePlayerStore();
const list = ref([]);
const loading = ref(true);
const total = ref(0);
const page = ref(1);
const pageSize = 10;

const shareVisible = ref(false);
const shareDemo = ref(null);
const shareLink = ref('');
const expireDays = ref(7);
const creatingShare = ref(false);

async function load() {
  loading.value = true;
  try {
    const data = await listMine({ page: page.value, pageSize });
    list.value = data.list.map((item) => ({ ...item, _switching: false }));
    total.value = data.total;
  } catch {
    list.value = [];
  } finally {
    loading.value = false;
  }
}

function onPageChange(value) {
  page.value = value;
  load();
}

function play(row) {
  player.playDemo(row);
  ElMessage.success(`已加入播放队列：${row.title}`);
}

async function togglePublic(row, value) {
  row._switching = true;
  try {
    await updateDemoStatus(row.demoId, value ? 1 : 0);
    row.isPublic = Boolean(value);
    ElMessage.success(value ? '作品已设为公开' : '作品已设为私密');
  } catch {
    /* 失败时保持原状态 */
  } finally {
    row._switching = false;
  }
}

function openShare(row) {
  shareDemo.value = row;
  shareLink.value = '';
  expireDays.value = 7;
  shareVisible.value = true;
}

async function generateShare() {
  creatingShare.value = true;
  try {
    const data = await createShare(shareDemo.value.demoId, expireDays.value);
    shareLink.value = appUrl(`/share/${data.shareKey}`);
    ElMessage.success('分享链接已生成');
  } catch {
    /* 已提示 */
  } finally {
    creatingShare.value = false;
  }
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(shareLink.value);
    ElMessage.success('链接已复制');
  } catch {
    ElMessage.warning('复制失败，请手动复制');
  }
}

async function remove(row) {
  try {
    await ElMessageBox.confirm(
      `删除《${row.title}》后会立即下架并进入回收站，30 天内可恢复。确定删除吗？`,
      '删除作品',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
    );
  } catch {
    return;
  }
  await removeDemo(row.demoId);
  ElMessage.success('已移入回收站');
  if (list.value.length === 1 && page.value > 1) page.value -= 1;
  load();
}

onMounted(load);
</script>

<style scoped>
.demo-cell {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.demo-cell img {
  width: 46px;
  height: 46px;
  border-radius: 9px;
  object-fit: cover;
  flex-shrink: 0;
  background: #221f27;
}

.demo-cell-info {
  min-width: 0;
}

.cell-title {
  font-size: 13px;
  font-weight: 600;
}

.demo-cell small {
  color: var(--yy-text-3);
  font-size: 11px;
}

.status-cell {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}

.ok {
  color: #6fb98a;
}

.danger {
  color: var(--yy-danger);
}
</style>
