<template>
  <div v-if="community" class="page-wrap narrow">
    <div class="page-heading">
      <div>
        <h1>管理社群</h1>
        <p>{{ community.name }} · #{{ community.communityNo }}</p>
      </div>
      <router-link :to="`/community/${community.communityId}`"><el-button link>返回社群</el-button></router-link>
    </div>

    <el-tabs v-model="tab">
      <el-tab-pane label="成员" name="members">
        <el-input v-model="memberKeyword" placeholder="按昵称搜索成员" clearable style="max-width: 280px; margin-bottom: 12px" />
        <div v-if="!filteredMembers.length" class="section-card">没有匹配的成员</div>
        <div v-for="member in filteredMembers" :key="member.userId" class="row-card">
          <router-link :to="`/creator/${member.userId}`" class="person">
            <el-avatar :size="30" :src="fileUrl(member.avatar)" alt="用户头像" />
            <span>{{ member.nickname }}</span>
          </router-link>
          <span class="role">{{ roleLabel(member.role) }}</span>
          <el-button v-if="member.role !== 1" link type="danger" @click="removeMember(member)">移出</el-button>
        </div>
      </el-tab-pane>

      <el-tab-pane label="入群申请" name="applies">
        <div v-if="!applies.length" class="section-card">没有待处理申请</div>
        <div v-for="apply in applies" :key="apply.apply_id" class="row-card">
          <router-link :to="`/creator/${apply.user_id}`" class="person">
            <el-avatar :size="30" :src="fileUrl(apply.avatar)" alt="用户头像" />
            <span>{{ apply.nickname }}</span>
          </router-link>
          <span class="reason">{{ apply.reason || '未填写理由' }}</span>
          <div class="row-actions">
            <el-button size="small" type="primary" @click="handleApply(apply, 1)">通过</el-button>
            <el-button size="small" @click="handleApply(apply, 2)">拒绝</el-button>
          </div>
        </div>
      </el-tab-pane>

      <el-tab-pane label="社群黑名单" name="blacklist">
        <div v-if="!blacklist.length" class="section-card">黑名单为空</div>
        <div v-for="user in blacklist" :key="user.userId" class="row-card">
          <router-link :to="`/creator/${user.userId}`" class="person">
            <el-avatar :size="30" :src="fileUrl(user.avatar)" alt="用户头像" />
            <span>{{ user.nickname }}</span>
          </router-link>
          <el-button link @click="removeBlacklist(user)">移出黑名单</el-button>
        </div>
      </el-tab-pane>

      <el-tab-pane label="设置" name="settings">
        <div class="section-card">
          <el-form label-position="top">
            <el-form-item label="社群名称"><el-input v-model="form.name" maxlength="40" /></el-form-item>
            <el-form-item label="简介"><el-input v-model="form.description" type="textarea" :rows="2" maxlength="300" /></el-form-item>
            <el-form-item label="公告"><el-input v-model="form.announcement" type="textarea" :rows="2" maxlength="200" /></el-form-item>
            <el-form-item label="加入方式">
              <el-radio-group v-model="form.joinMode">
                <el-radio :value="1">自由加入</el-radio>
                <el-radio :value="2">密码加入</el-radio>
                <el-radio :value="3">申请审核</el-radio>
              </el-radio-group>
            </el-form-item>
            <el-form-item v-if="form.joinMode === 2" label="新密码（留空保持不变）">
              <el-input v-model="form.joinPassword" type="password" show-password />
            </el-form-item>
            <el-form-item label="公开状态"><el-switch v-model="form.isPublic" active-text="公开" inactive-text="私密" /></el-form-item>
            <el-button type="primary" :loading="saving" @click="saveSettings">保存设置</el-button>
          </el-form>

          <div v-if="community.role === 1" class="transfer">
            <h3>移交群主</h3>
            <p>群主退出前可移交给群内成员。</p>
            <div class="transfer-row">
              <el-input v-model="transferId" placeholder="成员用户 ID" />
              <el-button @click="transfer">移交</el-button>
            </div>
            <h3 class="danger-title">解散社群</h3>
            <p>解散后社群将进入只读期，公开社群保留归档页，私密社群到期删除，请谨慎操作。</p>
            <el-button type="danger" plain @click="dissolve">申请解散</el-button>
          </div>
        </div>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  getCommunity,
  getCommunityApplies,
  getCommunityBlacklist,
  getCommunityMembers,
  handleCommunityApply,
  dissolveCommunity,
  removeCommunityBlacklist,
  removeCommunityMember,
  transferCommunity,
  updateCommunity,
} from '@/api/community';
import { fileUrl } from '@/utils/media';

const route = useRoute();
const community = ref(null);
const tab = ref('members');
const members = ref([]);
const applies = ref([]);
const blacklist = ref([]);
const saving = ref(false);
const transferId = ref('');
const memberKeyword = ref('');
const form = reactive({ name: '', description: '', announcement: '', joinMode: 1, joinPassword: '', isPublic: true });

const filteredMembers = computed(() => {
  const keyword = memberKeyword.value.trim().toLowerCase();
  return members.value.filter((member) => !keyword || String(member.nickname || '').toLowerCase().includes(keyword));
});

function roleLabel(role) {
  return { 1: '群主', 2: '管理员', 3: '成员' }[role] || '成员';
}

async function load() {
  const data = await getCommunity(route.params.id);
  community.value = data;
  Object.assign(form, {
    name: data.name,
    description: data.description || '',
    announcement: data.announcement || '',
    joinMode: data.joinMode,
    joinPassword: '',
    isPublic: data.isPublic,
  });
  members.value = (await getCommunityMembers(route.params.id)).list;
  applies.value = (await getCommunityApplies(route.params.id)).list;
  blacklist.value = (await getCommunityBlacklist(route.params.id)).list;
}

async function removeMember(member) {
  try {
    await ElMessageBox.confirm(`将 ${member.nickname} 移出社群并加入社群黑名单？`, '移出成员', { type: 'warning' });
  } catch {
    return;
  }
  await removeCommunityMember(route.params.id, member.userId);
  ElMessage.success('已移出');
  await load();
}

async function handleApply(apply, status) {
  await handleCommunityApply(route.params.id, apply.apply_id, status);
  ElMessage.success(status === 1 ? '已通过' : '已拒绝');
  await load();
}

async function dissolve() {
  try {
    await ElMessageBox.confirm(
      '解散后社群进入只读期，7 天后公开社群保留归档页、私密社群删除全部数据。确定继续吗？',
      '申请解散社群',
      { type: 'warning', confirmButtonText: '确认解散' }
    );
  } catch {
    return;
  }
  await dissolveCommunity(route.params.id);
  ElMessage.success('解散申请已提交');
  await load();
}

async function removeBlacklist(user) {
  await removeCommunityBlacklist(route.params.id, user.userId);
  ElMessage.success('已移出黑名单');
  await load();
}

async function saveSettings() {
  saving.value = true;
  try {
    await updateCommunity(route.params.id, form);
    ElMessage.success('设置已保存');
    await load();
  } finally {
    saving.value = false;
  }
}

async function transfer() {
  if (!transferId.value) {
    ElMessage.warning('填写成员用户 ID');
    return;
  }
  await transferCommunity(route.params.id, Number(transferId.value));
  ElMessage.success('群主已移交');
  await load();
}

onMounted(load);
</script>

<style scoped>
.row-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 4px;
  border-bottom: 1px solid var(--yy-line);
}

.person {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--yy-text);
  min-width: 160px;
}

.role {
  font-size: 12px;
  color: var(--yy-text-3);
}

.reason {
  flex: 1;
  color: var(--yy-text-3);
  font-size: 12px;
}

.row-actions {
  display: flex;
  gap: 6px;
}

.transfer {
  margin-top: 26px;
  padding-top: 18px;
  border-top: 1px solid var(--yy-line);
}

.transfer h3 {
  margin: 0 0 4px;
  font-size: 14px;
}

.transfer p {
  margin: 0 0 10px;
  color: var(--yy-text-3);
  font-size: 12px;
}

.transfer-row {
  display: flex;
  gap: 8px;
  max-width: 320px;
}
</style>
