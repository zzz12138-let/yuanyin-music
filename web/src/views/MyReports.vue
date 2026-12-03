<template>
  <div class="page-wrap narrow">
    <div class="page-heading">
      <div>
        <h1>我的举报</h1>
        <p>每一次反馈都会被记录，处理结果也会同步到消息中心。</p>
      </div>
      <router-link to="/notifications"><el-button link>查看消息</el-button></router-link>
    </div>

    <div v-if="loading" class="section-card"><el-skeleton :rows="4" animated /></div>
    <div v-else-if="!list.length" class="section-card empty-card">还没有提交过举报</div>
    <div v-else class="report-list">
      <article v-for="item in list" :key="item.report_id" class="report-item">
        <div class="report-head">
          <span class="target">{{ targetLabel(item.target_type) }} #{{ item.target_id }}</span>
          <el-tag :type="statusMeta(item.status).type" size="small" effect="plain">{{ statusMeta(item.status).label }}</el-tag>
        </div>
        <p v-if="item.target_title" class="target-title">「{{ item.target_title }}」</p>
        <p class="reason">{{ item.reason }}<span v-if="item.description"> · {{ item.description }}</span></p>
        <p v-if="item.remark" class="remark">处理备注：{{ item.remark }}</p>
        <span class="time">{{ formatDateTime(item.created_at) }}</span>
      </article>
    </div>

    <div v-if="total > pageSize" class="pagination-bar">
      <el-pagination layout="prev, pager, next" :total="total" :page-size="pageSize" :current-page="page" background @current-change="onPage" />
    </div>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import { getMyReports } from '@/api/report';
import { formatDateTime } from '@/utils/format';

const list = ref([]);
const total = ref(0);
const loading = ref(true);
const page = ref(1);
const pageSize = 10;
const TARGET_LABELS = { 1: '作品', 2: '用户', 3: '歌单', 4: '评论', 5: '社群帖子', 6: '招募' };

const targetLabel = (type) => TARGET_LABELS[type] || '内容';
const statusMeta = (value) =>
  value === 1 ? { label: '已处理', type: 'success' } : value === 2 ? { label: '已驳回', type: 'info' } : { label: '处理中', type: 'warning' };

async function load() {
  loading.value = true;
  try {
    const data = await getMyReports({ page: page.value, pageSize });
    list.value = data.list;
    total.value = data.total;
  } finally {
    loading.value = false;
  }
}

function onPage(value) {
  page.value = value;
  load();
}

onMounted(load);
</script>

<style scoped>
.report-list { display: flex; flex-direction: column; gap: 10px; }
.report-item { padding: 14px 16px; border-radius: 12px; background: var(--yy-bg-soft); border: 1px solid var(--yy-line); }
.report-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.target { font-size: 13px; font-weight: 600; }
.target-title { margin-top: 6px; font-size: 12px; color: var(--yy-text-2); }
.reason { margin-top: 6px; font-size: 13px; }
.remark { margin-top: 6px; font-size: 12px; color: var(--yy-accent); }
.time { display: inline-block; margin-top: 8px; font-size: 11px; color: var(--yy-text-3); }
</style>
