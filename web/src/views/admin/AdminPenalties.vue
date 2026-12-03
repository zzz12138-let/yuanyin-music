<template>
  <div>
    <div class="page-heading">
      <div>
        <h2>处罚与申诉</h2>
        <p>四级处罚人工执行，所有动作写入管理员操作日志。</p>
      </div>
    </div>

    <AdminNav />

    <el-tabs v-model="tab">
      <el-tab-pane label="处罚记录" name="penalties">
        <div class="section-card">
          <h3>执行处罚</h3>
          <el-form :inline="true" label-width="80px">
            <el-form-item label="用户 ID"><el-input v-model="form.userId" style="width: 110px" /></el-form-item>
            <el-form-item label="等级">
              <el-select v-model="form.level" style="width: 130px">
                <el-option label="内容下架" :value="1" />
                <el-option label="账号警告" :value="2" />
                <el-option label="短期禁言" :value="3" />
                <el-option label="永久封禁" :value="4" />
              </el-select>
            </el-form-item>
            <el-form-item v-if="form.level === 1" label="内容">
              <el-select v-model="form.contentType" style="width: 110px">
                <el-option label="作品" :value="1" />
                <el-option label="评论" :value="2" />
                <el-option label="帖子" :value="3" />
                <el-option label="招募" :value="4" />
              </el-select>
              <el-input v-model="form.contentId" placeholder="内容 ID" style="width: 110px; margin-left: 6px" />
            </el-form-item>
            <el-form-item v-if="form.level === 3" label="禁言">
              <el-select v-model="form.muteDays" style="width: 110px">
                <el-option v-for="day in [3, 7, 30]" :key="day" :label="`${day} 天`" :value="day" />
              </el-select>
            </el-form-item>
            <el-form-item label="原因"><el-input v-model="form.reason" style="width: 220px" /></el-form-item>
            <el-button type="danger" :loading="submitting" @click="submit">执行处罚</el-button>
          </el-form>
        </div>

        <el-table :data="penalties" v-loading="loading" empty-text="暂无处罚记录">
          <el-table-column prop="penalty_id" label="ID" width="60" />
          <el-table-column label="用户" width="150">
            <template #default="{ row }">{{ row.nickname }} (#{{ row.user_id }})</template>
          </el-table-column>
          <el-table-column label="等级" width="110">
            <template #default="{ row }">{{ levelLabel(row.level) }}</template>
          </el-table-column>
          <el-table-column prop="reason" label="原因" min-width="180" />
          <el-table-column label="时间" width="160">
            <template #default="{ row }">{{ formatDateTime(row.created_at) }}</template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="申诉处理" name="appeals">
        <el-table :data="appeals" v-loading="appealLoading" empty-text="没有待处理申诉">
          <el-table-column prop="appeal_id" label="ID" width="60" />
          <el-table-column label="用户" width="150">
            <template #default="{ row }">{{ row.nickname }} (#{{ row.user_id }})</template>
          </el-table-column>
          <el-table-column label="原处罚" width="110">
            <template #default="{ row }">{{ levelLabel(row.level) }}</template>
          </el-table-column>
          <el-table-column prop="content" label="申诉说明" min-width="220" />
          <el-table-column label="操作" width="150">
            <template #default="{ row }">
              <el-button link type="primary" @click="handleAppeal(row, 2)">撤销</el-button>
              <el-button link @click="handleAppeal(row, 1)">维持</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import AdminNav from '@/components/AdminNav.vue';
import {
  adminCreatePenalty,
  adminHandleAppeal,
  adminListAppeals,
  adminListPenalties,
} from '@/api/penalty';
import { formatDateTime } from '@/utils/format';

const tab = ref('penalties');
const penalties = ref([]);
const appeals = ref([]);
const loading = ref(true);
const appealLoading = ref(true);
const submitting = ref(false);
const form = reactive({ userId: '', level: 2, reason: '', contentType: 1, contentId: '', muteDays: 7 });

function levelLabel(level) {
  return { 1: '内容下架', 2: '账号警告', 3: '短期禁言', 4: '永久封禁' }[level] || '';
}

async function loadPenalties() {
  loading.value = true;
  try {
    const data = await adminListPenalties({ page: 1, pageSize: 50 });
    penalties.value = data.list;
  } finally {
    loading.value = false;
  }
}

async function loadAppeals() {
  appealLoading.value = true;
  try {
    const data = await adminListAppeals({ page: 1, pageSize: 50, status: 0 });
    appeals.value = data.list;
  } finally {
    appealLoading.value = false;
  }
}

async function submit() {
  if (!form.userId || !form.reason.trim()) {
    ElMessage.warning('填写用户 ID 和处罚原因');
    return;
  }
  submitting.value = true;
  try {
    await adminCreatePenalty({
      userId: Number(form.userId),
      level: form.level,
      reason: form.reason.trim(),
      contentType: form.level === 1 ? form.contentType : undefined,
      contentId: form.level === 1 ? Number(form.contentId) : undefined,
      muteDays: form.level === 3 ? form.muteDays : undefined,
    });
    ElMessage.success('处罚已执行');
    form.reason = '';
    await loadPenalties();
  } finally {
    submitting.value = false;
  }
}

async function handleAppeal(row, status) {
  await adminHandleAppeal(row.appeal_id, status);
  ElMessage.success(status === 2 ? '已撤销处罚' : '已维持处罚');
  await loadAppeals();
}

onMounted(() => {
  loadPenalties();
  loadAppeals();
});
</script>
