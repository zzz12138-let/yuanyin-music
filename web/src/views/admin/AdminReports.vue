<template>
  <div>
    <div class="page-heading">
      <div>
        <h2>举报处理</h2>
        <p>人工审核兜底。处理结果会写入管理员操作日志，便于回溯。</p>
      </div>
    </div>

    <AdminNav />

    <div class="section-card">
      <div class="filter-bar">
        <el-radio-group v-model="status" @change="reload">
          <el-radio-button value="all">全部</el-radio-button>
          <el-radio-button :value="0">待处理</el-radio-button>
          <el-radio-button :value="1">已处理</el-radio-button>
          <el-radio-button :value="2">已驳回</el-radio-button>
        </el-radio-group>
        <div class="batch-tools">
          <span class="muted">共 {{ total }} 条</span>
          <el-button size="small" plain :disabled="!selected.length" @click="batchDismiss">批量取消举报</el-button>
        </div>
      </div>

      <el-table :data="list" v-loading="loading" style="width: 100%" empty-text="暂无举报记录" @selection-change="onSelectionChange">
        <el-table-column type="selection" width="44" />
        <el-table-column prop="report_id" label="ID" width="70" />
        <el-table-column label="举报人" width="140">
          <template #default="{ row }">{{ row.reporter_nickname || `用户 #${row.reporter_id}` }}</template>
        </el-table-column>
        <el-table-column label="对象" min-width="180">
          <template #default="{ row }">
            {{ targetLabel(row.target_type) }} #{{ row.target_id }}
            <span v-if="row.target_title" class="target-title">「{{ row.target_title }}」</span>
          </template>
        </el-table-column>
        <el-table-column prop="reason" label="原因" width="120" />
        <el-table-column label="补充说明" min-width="180">
          <template #default="{ row }">{{ row.description || '—' }}</template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="statusMeta(row.status).type" size="small" effect="plain">
              {{ statusMeta(row.status).label }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="提交时间" width="155">
          <template #default="{ row }">{{ formatDateTime(row.created_at) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="165" fixed="right">
          <template #default="{ row }">
            <template v-if="row.status === 0">
              <el-button link type="primary" @click="openReview(row, 1)">
                处理
              </el-button>
              <el-button link type="danger" @click="openReview(row, 2)">
                驳回
              </el-button>
            </template>
            <el-button v-else link @click="openReview(row, 0)">改回待处理</el-button>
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

    <el-dialog v-model="reviewVisible" title="处理举报" width="520px">
      <div class="review-target">
        <strong>{{ targetLabel(reviewRow?.target_type) }} #{{ reviewRow?.target_id }}</strong>
        <span v-if="reviewRow?.target_title">「{{ reviewRow.target_title }}」</span>
        <p>{{ reviewRow?.reason }} · {{ reviewRow?.description || '无补充说明' }}</p>
      </div>
      <el-form label-position="top">
        <el-form-item label="违规类型（与规则中心对齐）">
          <el-select v-model="violationType" placeholder="选择违规类型" clearable style="width: 100%">
            <el-option v-for="item in VIOLATION_TYPES" :key="item" :label="item" :value="item" />
          </el-select>
        </el-form-item>
        <el-form-item label="处理备注（举报人可见）">
          <el-input v-model="remark" type="textarea" :rows="3" maxlength="500" show-word-limit placeholder="例如：已下架内容并对作者警告" />
        </el-form-item>
        <el-checkbox v-model="notifyReporter">通知举报人处理结果</el-checkbox>
      </el-form>
      <template #footer>
        <el-button @click="reviewVisible = false">取消</el-button>
        <el-button type="primary" :loading="handling" @click="submitReview">确认处理</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import AdminNav from '@/components/AdminNav.vue';
import { batchReports, listReports, updateReportStatus } from '@/api/admin';
import { formatDateTime } from '@/utils/format';

const list = ref([]);
const loading = ref(true);
const total = ref(0);
const page = ref(1);
const pageSize = 10;
const status = ref('all');
const handling = ref(null);
const selected = ref([]);
const reviewVisible = ref(false);
const reviewRow = ref(null);
const reviewStatus = ref(1);
const remark = ref('');
const violationType = ref('');
const notifyReporter = ref(true);
const VIOLATION_TYPES = ['色情低俗', '抄袭侵权', '人身攻击', '违法违规', '垃圾广告', '违规内容', '虚假信息', '其他'];

const TARGET_LABELS = { 1: '作品', 2: '用户', 3: '歌单', 4: '评论', 5: '社群帖子', 6: '招募' };
const targetLabel = (type) => TARGET_LABELS[type] || '未知';

function statusMeta(value) {
  if (value === 1) return { label: '已处理', type: 'success' };
  if (value === 2) return { label: '已驳回', type: 'info' };
  return { label: '待处理', type: 'warning' };
}

async function load() {
  loading.value = true;
  try {
    const params = { page: page.value, pageSize };
    if (status.value !== 'all') params.status = status.value;
    const data = await listReports(params);
    list.value = data.list;
    total.value = data.total;
  } catch {
    list.value = [];
  } finally {
    loading.value = false;
  }
}

function reload() {
  page.value = 1;
  load();
}

function onSelectionChange(rows) {
  selected.value = rows;
}

async function batchDismiss() {
  if (!selected.value.length) return;
  try {
    await ElMessageBox.confirm(`确认批量取消选中的 ${selected.value.length} 条举报？`, '批量取消举报', { type: 'warning' });
  } catch {
    return;
  }
  await batchReports(selected.value.map((row) => row.report_id), 'dismiss');
  ElMessage.success('已批量取消举报');
  selected.value = [];
  await load();
}

function onPageChange(value) {
  page.value = value;
  load();
}

function openReview(row, next) {
  reviewRow.value = row;
  reviewStatus.value = next;
  remark.value = row.remark || '';
  violationType.value = row.violation_type || '';
  notifyReporter.value = Number(row.notify_reporter) !== 0;
  reviewVisible.value = true;
}

async function submitReview() {
  if (!reviewRow.value) return;
  handling.value = reviewRow.value.report_id;
  try {
    await updateReportStatus(reviewRow.value.report_id, reviewStatus.value, {
      remark: remark.value,
      violationType: violationType.value,
      notifyReporter: notifyReporter.value,
    });
    ElMessage.success(reviewStatus.value === 1 ? '已标记为处理完成' : reviewStatus.value === 2 ? '已驳回该举报' : '已改回待处理');
    reviewVisible.value = false;
    await load();
  } finally {
    handling.value = null;
  }
}

onMounted(load);
</script>

<style scoped>
.filter-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}

.batch-tools {
  display: flex;
  align-items: center;
  gap: 12px;
}

.target-title {
  color: #7a7790;
  font-size: 12px;
}
.review-target {
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--yy-bg-soft);
  margin-bottom: 14px;
  font-size: 13px;
}
.review-target p { margin-top: 6px; color: var(--yy-text-3); font-size: 12px; }
</style>
