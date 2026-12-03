<template>
  <div>
    <div class="page-heading">
      <div>
        <h2>操作日志</h2>
        <p>管理员的关键操作全部留痕，可追溯、可复核。</p>
      </div>
      <span class="muted" style="font-size: 12px">共 {{ total }} 条</span>
    </div>

    <AdminNav />

    <div class="section-card">
      <div class="toolbar">
        <el-input v-model="filters.adminId" placeholder="操作人 ID" clearable style="width: 120px" @keyup.enter="reload" />
        <el-input v-model="filters.action" placeholder="操作类型，如 report_handle" clearable style="width: 220px" @keyup.enter="reload" />
        <el-date-picker v-model="filters.range" type="daterange" value-format="YYYY-MM-DD" start-placeholder="开始日期" end-placeholder="结束日期" style="width: 260px" @change="reload" />
        <el-button type="primary" @click="reload">查询</el-button>
      </div>
      <el-table :data="list" v-loading="loading" style="width: 100%" empty-text="还没有管理员操作记录">
        <el-table-column label="时间" width="170">
          <template #default="{ row }">{{ formatDateTime(row.created_at) }}</template>
        </el-table-column>
        <el-table-column label="操作人" width="150">
          <template #default="{ row }">
            {{ row.admin_nickname || `管理员 #${row.admin_id}` }}
            <small class="muted">@{{ row.admin_username }}</small>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="150">
          <template #default="{ row }">
            <el-tag size="small" effect="plain">{{ actionLabel(row.action) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="对象" width="120">
          <template #default="{ row }">
            {{ row.target_type ? `${targetLabel(row.target_type)} #${row.target_id ?? '-'}` : '-' }}
          </template>
        </el-table-column>
        <el-table-column label="详情" min-width="240">
          <template #default="{ row }">
            <span class="detail">{{ row.detail || '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="ip" label="IP" width="150" />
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
import { onMounted, reactive, ref } from 'vue';
import AdminNav from '@/components/AdminNav.vue';
import { listAdminLogs } from '@/api/admin';
import { formatDateTime } from '@/utils/format';

const list = ref([]);
const loading = ref(true);
const total = ref(0);
const page = ref(1);
const pageSize = 10;
const filters = reactive({ adminId: '', action: '', range: [] });

const ACTION_LABELS = {
  user_status: '账号状态变更',
  user_reset_password: '重置用户密码',
  demo_visibility: '作品可见性',
  demo_delete: '删除作品',
  demo_purge: '永久删除作品',
  setting_update: '系统开关变更',
  report_handle: '举报处理',
  appeal_handle: '申诉审核',
  demo_batch_block: '批量下架作品',
  demo_batch_delete: '批量删除作品',
  user_batch_warn: '批量警告用户',
  user_batch_mute: '批量禁言用户',
  user_batch_ban: '批量封禁用户',
  comment_batch_delete: '批量删除评论',
  system_reset_rate_limit: '重置限流计数',
  system_cleanup_logs: '清理过期日志',
  report_batch_dismiss: '批量取消举报',
  report_batch_pending: '批量改回待处理',
  user_batch_unban: '批量解封用户',
  demo_batch_public: '批量解封作品',
  demo_batch_restore: '批量恢复作品',
  demo_feature: '标记精选',
  demo_unfeature: '取消精选',
  system_export_report: '导出运营报表',
  system_cleanup_expired: '清理过期日志与通知',
  post_batch_delete: '批量删除帖子',
};

const actionLabel = (action) => ACTION_LABELS[action] || action;
const targetLabel = (type) => ({ user: '用户', demo: '作品', setting: '开关' }[type] || type);

async function load() {
  loading.value = true;
  try {
    const params = { page: page.value, pageSize };
    if (filters.adminId) params.adminId = filters.adminId;
    if (filters.action) params.action = filters.action;
    if (filters.range?.length === 2) { params.from = filters.range[0]; params.to = filters.range[1]; }
    const data = await listAdminLogs(params);
    list.value = data.list;
    total.value = data.total;
  } catch {
    list.value = [];
  } finally {
    loading.value = false;
  }
}

function reload() { page.value = 1; load(); }

function onPageChange(value) {
  page.value = value;
  load();
}

onMounted(load);
</script>

<style scoped>
.detail {
  font-size: 11.5px;
  color: var(--yy-ink-3);
  word-break: break-all;
}

.muted {
  font-size: 10.5px;
}
</style>
