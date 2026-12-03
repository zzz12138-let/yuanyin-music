<template>
  <div>
    <div class="page-heading">
      <div>
        <h2>治理看板</h2>
        <p>只做基础统计，帮助快速掌握社区状态。</p>
      </div>
      <el-button link @click="load">刷新</el-button>
    </div>
    <AdminNav />

    <div v-if="loading" class="section-card"><el-skeleton :rows="5" animated /></div>
    <template v-else>
      <div class="stat-grid">
        <div class="stat-card"><span>待处理举报</span><strong>{{ data.pendingReports }}</strong></div>
        <div class="stat-card"><span>今日新增举报</span><strong>{{ data.todayReports }}</strong></div>
        <div class="stat-card"><span>今日新增用户</span><strong>{{ data.todayUsers }}</strong></div>
        <div class="stat-card"><span>待审核申诉</span><strong>{{ data.pendingAppeals }}</strong></div>
      </div>

      <div class="overview-grid">
        <div class="overview-card"><span>总用户</span><strong>{{ data.overview?.totalUsers || 0 }}</strong></div>
        <div class="overview-card"><span>总作品</span><strong>{{ data.overview?.totalDemos || 0 }}</strong></div>
        <div class="overview-card"><span>今日新增作品</span><strong>{{ data.overview?.todayDemos || 0 }}</strong></div>
        <div class="overview-card"><span>总社群</span><strong>{{ data.overview?.totalCommunities || 0 }}</strong></div>
        <div class="overview-card"><span>今日新增帖子</span><strong>{{ data.overview?.todayPosts || 0 }}</strong></div>
        <div class="overview-card"><span>举报处理率</span><strong>{{ data.overview?.reportRate || 0 }}%</strong></div>
      </div>

      <div class="section-card">
        <h3 class="card-title">近 7 天趋势</h3>
        <div class="trend-grid">
          <div class="trend-block">
            <strong>用户增长</strong>
            <div class="trend-bars">
              <div v-for="item in data.trends?.users || []" :key="item.date" class="trend-bar">
                <i :style="{ height: `${trendHeight(item.count, 'users')}%` }" />
                <small>{{ item.date.slice(5) }}</small>
              </div>
            </div>
          </div>
          <div class="trend-block">
            <strong>作品发布</strong>
            <div class="trend-bars">
              <div v-for="item in data.trends?.demos || []" :key="item.date" class="trend-bar">
                <i :style="{ height: `${trendHeight(item.count, 'demos')}%` }" />
                <small>{{ item.date.slice(5) }}</small>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="section-card">
        <h3 class="card-title">违规类型占比</h3>
        <div v-if="data.violationTypes?.length" class="ratio-list">
          <div v-for="item in data.violationTypes" :key="item.reason" class="ratio-row">
            <span>{{ item.reason }}</span>
            <div class="ratio-bar"><i :style="{ width: `${percent(item.total)}%` }" /></div>
            <small>{{ item.total }}</small>
          </div>
        </div>
        <p v-else class="muted">暂无举报数据。</p>
      </div>

      <div class="section-card">
        <h3 class="card-title">服务状态</h3>
        <div v-if="data.system" class="service-grid">
          <div><span>后端运行</span><strong>{{ data.system.uptimeText }}</strong></div>
          <div><span>数据库</span><strong :class="{ 'ok-text': data.system.db === 'ok', 'bad-text': data.system.db !== 'ok' }">{{ data.system.db === 'ok' ? '正常' : '异常' }}</strong></div>
          <div><span>版本</span><strong>{{ data.system.version }}</strong></div>
          <div><span>Node</span><strong>{{ data.system.node }}</strong></div>
        </div>
        <div class="disk-grid">
          <div v-for="disk in disks" :key="disk.label" class="disk-item" :class="{ danger: disk.value?.usedPercent >= 80 }">
            <div class="disk-head"><span>{{ disk.label }}</span><strong>{{ disk.value?.usedPercent ?? '—' }}%</strong></div>
            <el-progress :percentage="disk.value?.usedPercent || 0" :stroke-width="8" :show-text="false" :color="disk.value?.usedPercent >= 80 ? '#f56c6c' : '#6c5ce7'" />
            <small v-if="disk.value">剩余 {{ disk.value.freeGb }}GB / 共 {{ disk.value.totalGb }}GB</small>
            <small v-else>暂时无法读取</small>
          </div>
        </div>
        <div class="emergency-tools">
          <el-button size="small" plain @click="resetRateLimit">重置限流计数</el-button>
          <el-button size="small" plain @click="cleanupLogs">清理 90 天前日志</el-button>
          <el-button size="small" plain @click="cleanupExpired">清理 30 天前日志/通知</el-button>
          <el-button size="small" type="primary" plain @click="downloadReport">导出今日 CSV</el-button>
        </div>
        <p class="muted">应急工具会写入管理员操作日志；清理日志不会删除业务数据。</p>
      </div>

      <div class="section-card" :class="{ 'backup-failed': data.backup?.status === 'failed' }">
        <h3 class="card-title">最近备份</h3>
        <p v-if="data.backup?.status === 'success'">
          成功 · {{ data.backup.time }} · {{ data.backup.file }}
          <span v-if="data.backup.tables">（校验 {{ data.backup.tables }} 张表）</span>
        </p>
        <p v-else-if="data.backup?.status === 'failed'" class="failed-text">
          备份失败 · {{ data.backup.time }}。请检查磁盘空间、mysqldump 路径与数据库权限。
        </p>
        <p v-else class="muted">还没有备份状态记录，执行一次备份后再查看。</p>
        <p class="muted">备份失败不会影响站点运行，但请尽快处理后重试。</p>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import AdminNav from '@/components/AdminNav.vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { cleanupAdminExpired, cleanupAdminLogs, exportDailyReport, getAdminDashboard, resetAdminRateLimit } from '@/api/admin';

const data = ref({ pendingReports: 0, todayReports: 0, todayUsers: 0, pendingAppeals: 0, violationTypes: [], overview: {}, trends: { users: [], demos: [] }, backup: null, system: null });
const loading = ref(true);

const total = computed(() => (data.value.violationTypes || []).reduce((sum, item) => sum + Number(item.total || 0), 0));
const disks = computed(() => [
  { label: '上传目录', value: data.value.system?.disk?.uploads },
  { label: '备份目录', value: data.value.system?.disk?.backups },
]);

function trendHeight(value, key) {
  const rows = data.value.trends?.[key] || [];
  const max = Math.max(1, ...rows.map((item) => Number(item.count) || 0));
  return Math.max(4, Math.round((Number(value) / max) * 100));
}

function percent(value) {
  if (!total.value) return 0;
  return Math.max(2, Math.round((Number(value) / total.value) * 100));
}

async function load() {
  loading.value = true;
  try {
    data.value = await getAdminDashboard();
  } finally {
    loading.value = false;
  }
}

async function resetRateLimit() {
  try {
    await ElMessageBox.confirm('确认清空当前所有内存限流计数？不会影响业务数据。', '重置限流计数', { type: 'warning' });
  } catch {
    return;
  }
  await resetAdminRateLimit();
  ElMessage.success('限流计数已重置');
}

async function cleanupExpired() {
  try {
    await ElMessageBox.confirm('确认清理 30 天前的日志、过期通知和玩法记录？', '清理过期数据', { type: 'warning' });
  } catch {
    return;
  }
  const data = await cleanupAdminExpired();
  ElMessage.success(`已清理通知 ${data.notifications || 0} 条、玩法 ${data.quiz?.quiz || 0} 条`);
}

async function downloadReport() {
  const blob = await exportDailyReport();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `yuanyin-daily-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
  ElMessage.success('今日报表已导出');
}

async function cleanupLogs() {
  try {
    await ElMessageBox.confirm('确认清理 90 天前的日志文件？', '清理日志', { type: 'warning' });
  } catch {
    return;
  }
  await cleanupAdminLogs();
  ElMessage.success('已触发日志清理');
}

onMounted(load);
</script>

<style scoped>
.overview-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  gap: 10px;
  margin-bottom: 16px;
}

.overview-card {
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--yy-bg-soft);
}

.overview-card span { display: block; color: var(--yy-text-3); font-size: 11px; }
.overview-card strong { display: block; margin-top: 4px; font-size: 20px; }
.trend-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; }
.trend-block > strong { display: block; margin-bottom: 10px; font-size: 13px; }
.trend-bars { display: flex; align-items: flex-end; gap: 8px; height: 110px; padding-top: 8px; border-bottom: 1px solid var(--yy-line); }
.trend-bar { flex: 1; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 4px; }
.trend-bar i { display: block; width: 100%; max-width: 30px; border-radius: 4px 4px 0 0; background: #8d80ee; min-height: 4px; }
.trend-bar small { color: var(--yy-text-3); font-size: 9px; white-space: nowrap; }

.service-grid,
.disk-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 12px;
  margin-bottom: 14px;
}

.service-grid > div,
.disk-item {
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--yy-bg-soft);
}

.service-grid span,
.disk-head span {
  display: block;
  font-size: 11px;
  color: var(--yy-text-3);
  margin-bottom: 4px;
}

.service-grid strong {
  font-size: 15px;
}

.ok-text { color: #67c23a; }
.bad-text { color: #f56c6c; }
.disk-head { display: flex; justify-content: space-between; align-items: baseline; }
.disk-item small { display: block; margin-top: 4px; color: var(--yy-text-3); font-size: 11px; }
.disk-item.danger { outline: 1px solid rgba(245, 108, 108, 0.55); }
.emergency-tools { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 4px; }

.stat-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}

.stat-card {
  padding: 18px;
  border-radius: 14px;
  border: 1px solid var(--yy-line);
  background: var(--yy-bg-soft);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.stat-card span { color: var(--yy-text-3); font-size: 12px; }
.stat-card strong { font-size: 26px; font-weight: 500; }

.ratio-list { display: flex; flex-direction: column; gap: 10px; }
.ratio-row { display: grid; grid-template-columns: 100px 1fr 40px; align-items: center; gap: 10px; font-size: 12px; }
.ratio-bar { height: 6px; border-radius: 999px; background: rgba(148, 163, 184, 0.16); overflow: hidden; }
.ratio-bar i { display: block; height: 100%; border-radius: 999px; background: var(--el-color-primary); }
.ratio-row small { color: var(--yy-text-3); text-align: right; }

.backup-failed { border-color: rgba(239, 68, 68, 0.5); }
.failed-text { color: var(--el-color-danger); font-weight: 600; }
</style>
