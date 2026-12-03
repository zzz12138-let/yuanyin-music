<template>
  <div>
    <div class="page-heading">
      <div>
        <h2>作品管理</h2>
        <p>下架违规作品、切换公开状态，或彻底清理严重违规内容。</p>
      </div>
    </div>

    <AdminNav />

    <div class="section-card">
      <div class="toolbar">
        <el-input
          v-model="keyword"
          placeholder="搜索作品标题 / 作者昵称"
          clearable
          style="width: 260px"
          @keyup.enter="search"
          @clear="search"
        >
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
        <el-select v-model="status" placeholder="全部状态" clearable style="width: 150px" @change="search">
          <el-option label="公开" value="public" />
          <el-option label="私密 / 下架" value="private" />
          <el-option label="回收站" value="deleted" />
        </el-select>
        <el-button type="primary" @click="search">查询</el-button>
        <el-button type="warning" plain :disabled="!selected.length" @click="batch('block')">批量下架</el-button>
        <el-button plain :disabled="!selected.length" @click="batch('public')">批量解封</el-button>
        <el-button plain :disabled="!selected.length" @click="batch('restore')">批量恢复</el-button>
        <el-button type="danger" plain :disabled="!selected.length" @click="batch('delete')">批量删除</el-button>
        <span class="muted" style="margin-left: auto; font-size: 12px">共 {{ total }} 首</span>
      </div>

      <el-table :data="list" v-loading="loading" style="width: 100%" @selection-change="selected = $event">
        <el-table-column type="selection" width="44" />
        <el-table-column prop="demoId" label="ID" width="70" />
        <el-table-column label="作品" min-width="240">
          <template #default="{ row }">
            <div class="demo-cell">
              <img :src="fileUrl(row.coverUrl)" alt="作品封面" />
              <div>
                <div class="title text-ellipsis">{{ row.title }}</div>
                <small>{{ row.categoryLabel }} · {{ formatDuration(row.duration) }}</small>
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="作者" width="130">
          <template #default="{ row }">{{ row.author?.nickname || '已注销用户' }}</template>
        </el-table-column>
        <el-table-column label="状态" width="120">
          <template #default="{ row }">
            <el-tag v-if="row.isDeleted" type="info" size="small" effect="plain">回收站</el-tag>
            <el-tag v-else-if="row.isPublic" type="success" size="small" effect="plain">公开</el-tag>
            <el-tag v-else type="warning" size="small" effect="plain">私密</el-tag>
            <el-tag v-if="row.isFeatured" class="featured-tag" type="danger" size="small" effect="plain">精选</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="数据" width="140">
          <template #default="{ row }">
            <span class="muted">{{ formatCount(row.playCount) }} 播放</span>
          </template>
        </el-table-column>
        <el-table-column label="发布时间" width="120">
          <template #default="{ row }">{{ formatDate(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="260" fixed="right">
          <template #default="{ row }">
            <el-button v-if="!row.isDeleted && row.isPublic" link type="primary" @click="$router.push(`/demo/${row.demoId}`)">
              查看
            </el-button>
            <el-button v-if="!row.isDeleted && row.isPublic" link type="warning" @click="setPublic(row, false)">
              下架
            </el-button>
            <el-button v-if="!row.isDeleted && !row.isPublic" link type="success" @click="setPublic(row, true)">
              设为公开
            </el-button>
            <el-button v-if="!row.isDeleted && row.isPublic" link type="primary" @click="setFeatured(row, !row.isFeatured)">
              {{ row.isFeatured ? '取消精选' : '标记精选' }}
            </el-button>
            <el-button v-if="!row.isDeleted" link type="danger" @click="remove(row)">删除</el-button>
            <el-button v-else link type="danger" @click="purge(row)">永久删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-bar">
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
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import AdminNav from '@/components/AdminNav.vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { adminDeleteDemo, adminPurgeDemo, batchDemos, listAdminDemos, setDemoFeatured, setDemoPublic } from '@/api/admin';
import { fileUrl } from '@/utils/media';
import { formatCount, formatDate, formatDuration } from '@/utils/format';

const list = ref([]);
const loading = ref(true);
const total = ref(0);
const selected = ref([]);
const page = ref(1);
const pageSize = 10;
const keyword = ref('');
const status = ref('');

async function load() {
  loading.value = true;
  try {
    const data = await listAdminDemos({
      page: page.value,
      pageSize,
      keyword: keyword.value || undefined,
      status: status.value || undefined,
    });
    list.value = data.list;
    total.value = data.total;
  } catch {
    list.value = [];
  } finally {
    loading.value = false;
  }
}

function search() {
  page.value = 1;
  load();
}

function onPageChange(value) {
  page.value = value;
  load();
}

async function setPublic(row, value) {
  try {
    await ElMessageBox.confirm(
      value ? `确定将《${row.title}》设为公开吗？` : `下架后《${row.title}》将转为私密，不再出现在公开列表。确定继续吗？`,
      value ? '设为公开' : '下架作品',
      { confirmButtonText: '确认', cancelButtonText: '取消', type: 'warning' }
    );
  } catch {
    return;
  }
  await setDemoPublic(row.demoId, value ? 1 : 0);
  ElMessage.success(value ? '已设为公开' : '已下架');
  load();
}

async function setFeatured(row, featured) {
  try {
    await ElMessageBox.confirm(
      `${featured ? '将《' + row.title + '》标记为首页精选' : '取消《' + row.title + '》的精选标记'}？`,
      featured ? '标记精选' : '取消精选',
      { type: 'warning' }
    );
  } catch {
    return;
  }
  await setDemoFeatured(row.demoId, featured ? 1 : 0);
  ElMessage.success(featured ? '已标记精选' : '已取消精选');
  load();
}

async function remove(row) {
  try {
    await ElMessageBox.confirm(
      `《${row.title}》将移入回收站并立即下架。确定删除吗？`,
      '删除违规作品',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
    );
  } catch {
    return;
  }
  await adminDeleteDemo(row.demoId);
  ElMessage.success('作品已移入回收站');
  load();
}

async function purge(row) {
  try {
    await ElMessageBox.confirm(
      `《${row.title}》将被永久删除，音频与封面文件一并清理，无法恢复。确定继续吗？`,
      '永久删除作品',
      { confirmButtonText: '永久删除', cancelButtonText: '取消', type: 'error' }
    );
  } catch {
    return;
  }
  await adminPurgeDemo(row.demoId);
  ElMessage.success('作品已永久删除');
  load();
}

async function batch(action) {
  const label = { block: '下架', public: '解封', restore: '恢复', delete: '删除' }[action] || '处理';
  try {
    await ElMessageBox.confirm(`确认批量${label}选中的 ${selected.value.length} 首作品？`, `批量${label}`, { type: 'warning' });
  } catch {
    return;
  }
  await batchDemos(selected.value.map((item) => item.demoId), action);
  ElMessage.success(`已批量${label}`);
  selected.value = [];
  await load();
}

onMounted(load);
</script>

<style scoped>
.featured-tag { margin-left: 4px; }

.demo-cell {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.demo-cell img {
  width: 42px;
  height: 42px;
  border-radius: 8px;
  object-fit: cover;
  background: #221f27;
  flex-shrink: 0;
}

.demo-cell .title {
  font-size: 13px;
  font-weight: 600;
}

.demo-cell small {
  font-size: 11px;
  color: var(--yy-text-3);
}
</style>
