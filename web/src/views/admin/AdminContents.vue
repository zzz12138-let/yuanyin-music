<template>
  <div>
    <div class="page-heading">
      <div>
        <h2>内容管理</h2>
        <p>批量处理评论与社群帖子，操作会写入管理员日志。</p>
      </div>
    </div>
    <AdminNav />
    <div class="section-card">
      <el-tabs v-model="tab" @tab-change="reload">
        <el-tab-pane label="评论" name="comment" />
        <el-tab-pane label="社群帖子" name="post" />
      </el-tabs>
      <div class="toolbar">
        <el-input v-model="keyword" placeholder="搜索内容" clearable style="width: 240px" @keyup.enter="reload" @clear="reload" />
        <el-button @click="reload">查询</el-button>
        <el-button type="danger" plain :disabled="!selected.length" @click="removeSelected">批量删除（{{ selected.length }}）</el-button>
        <span class="muted" style="margin-left: auto">共 {{ total }} 条</span>
      </div>
      <el-table :data="list" v-loading="loading" @selection-change="selected = $event">
        <el-table-column type="selection" width="44" />
        <el-table-column prop="comment_id" :label="tab === 'comment' ? '评论ID' : '帖子ID'" width="90">
          <template #default="{ row }">{{ tab === 'comment' ? row.comment_id : row.post_id }}</template>
        </el-table-column>
        <el-table-column label="作者" width="140">
          <template #default="{ row }">{{ row.nickname || row.username || '—' }}</template>
        </el-table-column>
        <el-table-column v-if="tab === 'post'" prop="community_name" label="社群" width="150" />
        <el-table-column prop="content" label="内容" min-width="300" show-overflow-tooltip />
        <el-table-column label="时间" width="155">
          <template #default="{ row }">{{ formatDateTime(row.created_at) }}</template>
        </el-table-column>
      </el-table>
      <div class="pagination-bar">
        <el-pagination layout="prev, pager, next" :total="total" :page-size="pageSize" :current-page="page" background @current-change="onPage" />
      </div>
    </div>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import AdminNav from '@/components/AdminNav.vue';
import { batchContents, listAdminComments, listAdminPosts } from '@/api/admin';
import { formatDateTime } from '@/utils/format';

const tab = ref('comment');
const list = ref([]);
const total = ref(0);
const loading = ref(true);
const page = ref(1);
const pageSize = 20;
const keyword = ref('');
const selected = ref([]);

async function load() {
  loading.value = true;
  try {
    const fn = tab.value === 'comment' ? listAdminComments : listAdminPosts;
    const data = await fn({ page: page.value, pageSize, keyword: keyword.value });
    list.value = data.list;
    total.value = data.total;
  } finally {
    loading.value = false;
  }
}
function reload() { page.value = 1; load(); }
function onPage(value) { page.value = value; load(); }

async function removeSelected() {
  try {
    await ElMessageBox.confirm(`删除选中的 ${selected.value.length} 条内容？该操作会记入日志。`, '批量删除', { type: 'warning' });
  } catch {
    return;
  }
  const ids = selected.value.map((item) => (tab.value === 'comment' ? item.comment_id : item.post_id));
  await batchContents(tab.value, ids);
  ElMessage.success('已批量删除');
  await load();
}
onMounted(load);
</script>
