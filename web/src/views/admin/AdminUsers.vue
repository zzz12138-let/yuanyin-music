<template>
  <div>
    <div class="page-heading">
      <div>
        <h2>用户管理</h2>
        <p>查看用户信息，执行禁言、封禁、解封与密码重置。</p>
      </div>
    </div>

    <AdminNav />

    <div class="section-card">
      <div class="toolbar">
        <el-input
          v-model="keyword"
          placeholder="搜索用户名 / 昵称 / 手机号"
          clearable
          style="width: 260px"
          @keyup.enter="search"
          @clear="search"
        >
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
        <el-select v-model="status" placeholder="全部状态" clearable style="width: 140px" @change="search">
          <el-option label="正常" :value="0" />
          <el-option label="禁言" :value="1" />
          <el-option label="封禁" :value="2" />
        </el-select>
        <el-button type="primary" @click="search">查询</el-button>
        <el-button plain :disabled="!selected.length" @click="batch('warn')">批量警告</el-button>
        <el-button type="warning" plain :disabled="!selected.length" @click="batch('mute')">批量禁言</el-button>
        <el-button type="danger" plain :disabled="!selected.length" @click="batch('ban')">批量封禁</el-button>
        <el-button plain :disabled="!selected.length" @click="batch('unban')">批量解封</el-button>
        <span class="muted" style="margin-left: auto; font-size: 12px">共 {{ total }} 个用户</span>
      </div>

      <el-table :data="list" v-loading="loading" style="width: 100%" @selection-change="selected = $event">
        <el-table-column type="selection" width="44" />
        <el-table-column prop="userId" label="ID" width="70" />
        <el-table-column label="用户" min-width="180">
          <template #default="{ row }">
            <div class="user-cell">
              <el-avatar :size="32" :src="fileUrl(row.avatar)" alt="用户头像" />
              <div>
                <div class="name">{{ row.nickname }}</div>
                <small>@{{ row.username }}</small>
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="phone" label="手机号" width="130" />
        <el-table-column label="状态" width="110">
          <template #default="{ row }">
            <el-tag :type="USER_STATUS[row.status]?.type || 'info'" effect="plain" size="small">
              {{ USER_STATUS[row.status]?.label || '未知' }}
            </el-tag>
            <el-tag v-if="row.deleteStatus === 1" type="warning" effect="plain" size="small" style="margin-left: 4px">注销中</el-tag>
            <el-tag v-if="row.deleteStatus === 2" type="info" effect="plain" size="small" style="margin-left: 4px">已注销</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="角色" width="90">
          <template #default="{ row }">
            <el-tag v-if="row.isAdmin" type="warning" size="small">管理员</el-tag>
            <span v-else class="muted">普通用户</span>
          </template>
        </el-table-column>
        <el-table-column label="注册时间" width="120">
          <template #default="{ row }">{{ formatDate(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="240" fixed="right">
          <template #default="{ row }">
            <el-button v-if="row.status === 0" link type="warning" :disabled="row.isAdmin" @click="changeStatus(row, 1)">
              禁言
            </el-button>
            <el-button v-if="row.status !== 2" link type="danger" :disabled="row.isAdmin" @click="changeStatus(row, 2)">
              封禁
            </el-button>
            <el-button v-if="row.status !== 0" link type="success" @click="changeStatus(row, 0)">解封</el-button>
            <el-button link type="primary" @click="openReset(row)">重置密码</el-button>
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

    <el-dialog v-model="resetVisible" title="重置用户密码" width="400px">
      <p class="form-hint" style="margin-top: 0">为用户「{{ resetTarget?.nickname }}」设置新密码，重置后该用户需使用新密码登录。</p>
      <el-input v-model="newPassword" placeholder="8-20 位，需含字母和数字" maxlength="20" show-password @keyup.enter="doReset" />
      <template #footer>
        <el-button @click="resetVisible = false">取消</el-button>
        <el-button type="primary" :loading="resetting" @click="doReset">确认重置</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import AdminNav from '@/components/AdminNav.vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { batchUsers, listUsers, resetUserPassword, setUserStatus } from '@/api/admin';
import { fileUrl } from '@/utils/media';
import { formatDate } from '@/utils/format';
import { USER_STATUS } from '@/utils/constants';

const list = ref([]);
const loading = ref(true);
const total = ref(0);
const selected = ref([]);
const page = ref(1);
const pageSize = 10;
const keyword = ref('');
const status = ref('');

const resetVisible = ref(false);
const resetTarget = ref(null);
const newPassword = ref('');
const resetting = ref(false);

async function load() {
  loading.value = true;
  try {
    const data = await listUsers({
      page: page.value,
      pageSize,
      keyword: keyword.value || undefined,
      status: status.value === '' ? undefined : status.value,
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

async function changeStatus(row, value) {
  const labels = { 0: '解封', 1: '禁言', 2: '封禁' };
  try {
    await ElMessageBox.confirm(
      `确定要对「${row.nickname}」执行「${labels[value]}」吗？${value === 2 ? '封禁后该用户将无法发布、评论或互动。' : ''}`,
      '账号状态变更',
      { confirmButtonText: labels[value], cancelButtonText: '取消', type: value === 2 ? 'error' : 'warning' }
    );
  } catch {
    return;
  }
  let purgeContent = false;
  if (value === 2) {
    try {
      await ElMessageBox.confirm(
        '是否同时下架该账号的全部作品、帖子和评论？选择「仅封禁」将保留内容但显示封禁标记。',
        '内容处理',
        { confirmButtonText: '同时下架', cancelButtonText: '仅封禁', distinguishCancelAndClose: true, type: 'warning' }
      );
      purgeContent = true;
    } catch (action) {
      if (action === 'close') return;
    }
  }
  await setUserStatus(row.userId, value, purgeContent);
  ElMessage.success(purgeContent ? '已封禁并下架全部内容' : `${labels[value]}成功`);
  load();
}

function openReset(row) {
  resetTarget.value = row;
  newPassword.value = '';
  resetVisible.value = true;
}

async function doReset() {
  if (!/^(?=.*[A-Za-z])(?=.*\d)[^\s]{8,20}$/.test(newPassword.value)) {
    ElMessage.warning('密码需为 8-20 位，且同时包含字母和数字');
    return;
  }
  resetting.value = true;
  try {
    await resetUserPassword(resetTarget.value.userId, newPassword.value);
    ElMessage.success('密码已重置');
    resetVisible.value = false;
  } catch {
    /* 已提示 */
  } finally {
    resetting.value = false;
  }
}

async function batch(action) {
  const labels = { warn: '警告', mute: '禁言', ban: '封禁', unban: '解封' };
  try {
    await ElMessageBox.confirm(`确认对选中的 ${selected.value.length} 位用户执行批量${labels[action]}？`, '批量操作', { type: 'warning' });
  } catch {
    return;
  }
  await batchUsers(selected.value.map((item) => item.userId), action);
  ElMessage.success(`已批量${labels[action]}`);
  selected.value = [];
  await load();
}

onMounted(load);
</script>

<style scoped>
.user-cell {
  display: flex;
  align-items: center;
  gap: 10px;
}

.name {
  font-size: 13px;
  font-weight: 600;
}

.user-cell small {
  color: var(--yy-text-3);
  font-size: 11px;
}
</style>
