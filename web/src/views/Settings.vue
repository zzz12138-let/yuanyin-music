<template>
  <div>
    <div class="page-heading">
      <div>
        <h2>个人设置</h2>
        <p>修改昵称有 30 天冷却期，修改密码后需要重新登录。</p>
      </div>
    </div>

    <div v-if="loading" class="section-card">
      <el-skeleton :rows="8" animated />
    </div>

    <div v-else class="settings-grid">
      <!-- 资料 -->
      <div class="section-card">
        <h3 class="card-title">基础资料</h3>

        <div class="avatar-row">
          <el-avatar :size="76" :src="fileUrl(profile?.avatar)" alt="用户头像" />
          <div class="avatar-actions">
            <el-button size="small" round :loading="uploadingAvatar" @click="pickAvatar">更换头像</el-button>
            <span class="form-hint">JPG / PNG，≤ 5MB</span>
            <input ref="avatarInput" type="file" accept=".jpg,.jpeg,.png" hidden @change="onAvatarChange" />
          </div>
        </div>

        <div class="soft-divider"></div>

        <div class="field-block">
          <div class="field-head">
            <label>昵称</label>
            <span v-if="nicknameLocked" class="lock-hint">
              <el-icon><Clock /></el-icon>{{ profile?.nicknameCooldown?.text }}
            </span>
          </div>
          <div class="inline-form">
            <el-input v-model="nickname" maxlength="20" :disabled="nicknameLocked" placeholder="昵称" />
            <el-button :disabled="nicknameLocked || nickname === profile?.nickname" :loading="savingNickname" @click="saveNickname">
              保存
            </el-button>
          </div>
          <p class="form-hint">昵称每 30 天可修改一次，用户名（{{ profile?.username }}）注册后不可修改。</p>
        </div>

        <div class="field-block">
          <label>个人简介</label>
          <el-input v-model="bio" type="textarea" :rows="3" maxlength="200" show-word-limit placeholder="介绍一下自己" />
          <div class="field-actions">
            <el-button size="small" :loading="savingBio" @click="saveBio">保存简介</el-button>
          </div>
        </div>

        <div class="field-block">
          <label>创作标签</label>
          <div class="tag-editor">
            <span v-for="tag in tags" :key="tag" class="tag-chip">
              {{ tag }}
              <button type="button" @click="tags = tags.filter((item) => item !== tag)">×</button>
            </span>
            <el-input
              v-if="tags.length < 3"
              v-model="tagInput"
              maxlength="8"
              placeholder="如：器乐 / 作词"
              style="width: 140px"
              @keyup.enter="addTag"
            />
            <el-button v-if="tags.length < 3" size="small" @click="addTag">添加</el-button>
          </div>
          <p class="form-hint">最多 3 个，每个不超过 8 个字，仅展示在个人主页。{{ tagCooldownText }}</p>
          <div class="field-actions">
            <el-button size="small" :loading="savingTags" :disabled="!tagCooldownAllowed" @click="saveTags">保存标签</el-button>
          </div>
        </div>

        <div class="field-block">
          <div class="field-head">
            <label>允许作品进入玩法题库</label>
          </div>
          <el-switch v-model="quizEnabled" active-text="允许" inactive-text="关闭" @change="saveQuizSetting" />
          <p class="form-hint">开启后，公开且时长不少于 30 秒的作品可能出现在「听歌识创作者」题目中；关闭后立即停止出题。</p>
        </div>

        <div class="field-block">
          <div class="field-head"><label>答对自定义题目时通知我</label></div>
          <el-switch v-model="quizNotify" active-text="通知" inactive-text="不通知" @change="saveQuizNotify" />
          <p class="form-hint">只发送轻量互动提醒，不展示答题用户信息。</p>
        </div>

        <div class="account-meta">
          <span>手机号：{{ maskPhone(profile?.phone) }}</span>
          <span>注册于 {{ formatDate(profile?.createdAt) }}</span>
        </div>
        <div class="field-actions">
          <el-button size="small" plain :loading="exporting" @click="downloadMyData">导出我的数据</el-button>
        </div>

        <router-link to="/my/reports" class="my-reports-link">我的举报与处理进度</router-link>
        <router-link to="/my/collections" class="my-reports-link">我的作品合集</router-link>
        <div class="social-placeholder">
          <router-link :to="`/creator/${profile.userId}/following`" class="social-count">关注 {{ followStats.followingCount }}</router-link>
          <router-link :to="`/creator/${profile.userId}/followers`" class="social-count">粉丝 {{ followStats.followersCount }}</router-link>
        </div>
      </div>

      <!-- 安全 -->
      <div class="section-card">
        <h3 class="card-title">账号安全</h3>

        <el-form ref="pwdFormRef" :model="pwdForm" :rules="pwdRules" label-position="top" @submit.prevent="savePassword">
          <el-form-item label="原密码" prop="oldPassword">
            <el-input v-model="pwdForm.oldPassword" type="password" show-password maxlength="20" />
          </el-form-item>
          <el-form-item label="新密码" prop="newPassword">
            <el-input v-model="pwdForm.newPassword" type="password" show-password maxlength="20" />
          </el-form-item>
          <el-form-item label="确认新密码" prop="confirmPassword">
            <el-input v-model="pwdForm.confirmPassword" type="password" show-password maxlength="20" />
          </el-form-item>
          <el-button type="primary" :loading="savingPassword" @click="savePassword">修改密码</el-button>
        </el-form>

        <div class="soft-divider"></div>

        <div class="danger-zone">
          <h4>账号注销</h4>
          <p class="form-hint">
            提交后账号进入 30 天冷静期，期间登录会自动撤销申请。冷静期结束后手机号、密码等敏感信息会被清空，公开内容保留并署名「已注销用户」。
          </p>

          <div v-if="profile?.deactivate?.pending" class="deactivate-pending">
            <el-icon><WarningFilled /></el-icon>
            <div>
              <strong>注销申请处理中</strong>
              <p>剩余 {{ profile.deactivate.remainingText }}，到期时间 {{ formatDateTime(profile.deactivate.deadline) }}</p>
            </div>
            <el-button size="small" round @click="cancelDeactivateHandler">撤销申请</el-button>
          </div>

          <el-button v-else type="danger" plain round @click="requestDeactivate">申请注销账号</el-button>
        </div>
      </div>

    <div class="section-card social-settings">
      <h3 class="card-title">隐私与社区</h3>
      <div class="setting-row">
        <div>
          <strong>公开关注 / 粉丝列表</strong>
          <p>默认仅本人可见，开启后其他登录用户可以查看。</p>
        </div>
        <el-switch v-model="privacy.followPublic" @change="savePrivacy" />
      </div>
      <div class="setting-row">
        <div>
          <strong>拒收陌生人私信</strong>
          <p>开启后，非互相关注的用户无法给你发私信。</p>
        </div>
        <el-switch v-model="privacy.rejectStrangerMessage" @change="savePrivacy" />
      </div>

      <div class="soft-divider"></div>
      <h4>我的黑名单</h4>
      <p v-if="!blacklist.length" class="form-hint">黑名单为空</p>
      <div v-for="user in blacklist" :key="user.userId" class="blacklist-row">
        <router-link :to="`/creator/${user.userId}`" class="blacklist-user">
          <el-avatar :size="28" :src="fileUrl(user.avatar)" alt="用户头像" />
          <span>{{ user.nickname }}</span>
        </router-link>
        <el-button link type="danger" size="small" @click="removeBlock(user)">移出</el-button>
      </div>

      <div class="soft-divider"></div>
      <h4>我的处罚</h4>
      <p v-if="!penalties.length" class="form-hint">没有处罚记录，继续保持。</p>
      <div v-for="item in penalties" :key="item.penalty_id" class="penalty-row">
        <div>
          <strong>{{ penaltyLevel(item.level) }} · {{ item.reason }}<span v-if="item.resolved" class="resolved-tag">已解除</span></strong>
          <p>{{ formatDateTime(item.created_at) }}<span v-if="item.appeal_id"> · 申诉{{ item.appeal_status === 0 ? '处理中' : item.appeal_status === 2 ? '已通过' : '未通过' }}</span></p>
        </div>
        <el-button v-if="!item.appeal_id" link type="primary" size="small" @click="submitAppeal(item)">申诉</el-button>
      </div>
      <router-link to="/rules" class="muted-link">查看社区规则与处罚标准</router-link>
      <router-link to="/rules#privacy" class="muted-link">查看隐私说明</router-link>
    </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { useAuthStore } from '@/store/auth';
import {
  cancelDeactivate,
  deactivate,
  updateNickname,
  updatePassword,
  updateProfile,
  updateTags,
  updateQuizNotify,
  uploadAvatar,
  exportMyData,
} from '@/api/user';
import { updateQuizSetting } from '@/api/quiz';
import { fileUrl } from '@/utils/media';
import { getBlacklist, getPrivacy, unblockUser, updatePrivacy } from '@/api/socialSettings';
import { getFollowStats } from '@/api/social';
import { appealPenalty, getMyPenalties } from '@/api/penalty';
import { formatDate, formatDateTime } from '@/utils/format';

const router = useRouter();
const auth = useAuthStore();

const profile = ref(null);
const loading = ref(true);
const nickname = ref('');
const bio = ref('');
const savingNickname = ref(false);
const savingBio = ref(false);
const savingTags = ref(false);
const exporting = ref(false);
const quizEnabled = ref(true);
const quizNotify = ref(true);
const tags = ref([]);
const tagInput = ref('');
const savingPassword = ref(false);
const uploadingAvatar = ref(false);
const avatarInput = ref(null);
const pwdFormRef = ref(null);

const pwdForm = reactive({ oldPassword: '', newPassword: '', confirmPassword: '' });
const privacy = reactive({ followPublic: false, rejectStrangerMessage: false });
const blacklist = ref([]);
const penalties = ref([]);
const followStats = ref({ followingCount: 0, followersCount: 0 });

const pwdRules = {
  oldPassword: [{ required: true, message: '请输入原密码', trigger: 'blur' }],
  newPassword: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    { pattern: /^(?=.*[A-Za-z])(?=.*\d)[^\s]{8,20}$/, message: '密码需为8-20位，且同时包含字母和数字', trigger: 'blur' },
  ],
  confirmPassword: [
    { required: true, message: '请再次输入新密码', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        if (value !== pwdForm.newPassword) callback(new Error('两次输入的密码不一致'));
        else callback();
      },
      trigger: 'blur',
    },
  ],
};

const nicknameLocked = computed(() => !profile.value?.nicknameCooldown?.allowed);
const tagCooldownAllowed = computed(() => profile.value?.tagCooldown?.allowed !== false);
const tagCooldownText = computed(() => {
  const cooldown = profile.value?.tagCooldown;
  return cooldown && cooldown.allowed === false ? `每 7 天可修改一次，${cooldown.text}` : '每 7 天可修改一次。';
});

function penaltyLevel(level) {
  return { 1: '内容下架', 2: '账号警告', 3: '短期禁言', 4: '永久封禁' }[level] || '处罚';
}

function addTag() {
  const value = tagInput.value.trim();
  if (!value) return;
  if (tags.value.length >= 3) {
    ElMessage.warning('最多设置 3 个创作标签');
    return;
  }
  if (value.length > 8) {
    ElMessage.warning('单个标签最多 8 个字');
    return;
  }
  if (tags.value.includes(value)) {
    ElMessage.warning('这个标签已经添加过了');
    return;
  }
  tags.value.push(value);
  tagInput.value = '';
}

async function saveTags() {
  savingTags.value = true;
  try {
    const data = await updateTags(tags.value);
    profile.value = { ...profile.value, creatorTags: data.creatorTags || tags.value, tagCooldown: data.tagCooldown || profile.value.tagCooldown };
    tags.value = [...(data.creatorTags || [])];
    ElMessage.success('创作标签已更新');
  } finally {
    savingTags.value = false;
  }
}

async function downloadMyData() {
  exporting.value = true;
  try {
    const data = await exportMyData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `yuanyin-data-${profile.value?.userId || 'me'}-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    ElMessage.success('数据已开始下载');
  } finally {
    exporting.value = false;
  }
}

async function saveQuizSetting(value) {
  try {
    const data = await updateQuizSetting(Boolean(value));
    profile.value = { ...profile.value, allowQuiz: data.allowQuiz };
    ElMessage.success(data.allowQuiz ? '已允许作品进入玩法题库' : '已关闭作品进入玩法题库');
  } catch {
    quizEnabled.value = profile.value?.allowQuiz !== false;
  }
}

async function saveQuizNotify(value) {
  try {
    const data = await updateQuizNotify(Boolean(value));
    profile.value = { ...profile.value, quizNotify: data.quizNotify };
    ElMessage.success(data.quizNotify ? '答对通知已开启' : '答对通知已关闭');
  } catch {
    quizNotify.value = profile.value?.quizNotify !== false;
  }
}

async function loadSocial() {
  try {
    Object.assign(privacy, await getPrivacy());
    blacklist.value = (await getBlacklist()).list;
    penalties.value = (await getMyPenalties()).list;
  } catch {
    /* 社交设置加载失败不阻塞资料页 */
  }
}

async function savePrivacy() {
  try {
    await updatePrivacy({ followPublic: privacy.followPublic, rejectStrangerMessage: privacy.rejectStrangerMessage });
    ElMessage.success('隐私设置已更新');
  } catch {
    /* 已提示 */
  }
}

async function removeBlock(user) {
  await unblockUser(user.userId);
  ElMessage.success('已移出黑名单');
  blacklist.value = blacklist.value.filter((item) => item.userId !== user.userId);
}

async function submitAppeal(item) {
  let content;
  try {
    const result = await ElMessageBox.prompt('简单说明申诉理由（至少 10 个字）', '提交申诉', {
      inputType: 'textarea',
      inputValidator: (value) => (value && value.trim().length >= 10 ? true : '至少写 10 个字'),
    });
    content = result.value.trim();
  } catch {
    return;
  }
  await appealPenalty(item.penalty_id, content);
  ElMessage.success('申诉已提交');
  await loadSocial();
}

async function load() {
  loading.value = true;
  try {
    const data = await auth.fetchMe();
    profile.value = data;
    quizEnabled.value = data.allowQuiz !== false;
    quizNotify.value = data.quizNotify !== false;
    nickname.value = data.nickname;
    bio.value = data.bio || '';
    tags.value = [...(data.creatorTags || [])];
    followStats.value = await getFollowStats(data.userId).catch(() => ({ followingCount: 0, followersCount: 0 }));
  } finally {
    loading.value = false;
  }
  await loadSocial();
}

function maskPhone(phone) {
  if (!phone) return '';
  return String(phone).replace(/(\d{3})\d{4}(\d{4})/, '$1****$2');
}

function pickAvatar() {
  avatarInput.value?.click();
}

async function onAvatarChange(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (!['jpg', 'jpeg', 'png'].includes(ext)) {
    ElMessage.error('头像仅支持 JPG / PNG');
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    ElMessage.error('头像不能超过 5MB');
    return;
  }
  uploadingAvatar.value = true;
  try {
    const data = await uploadAvatar(file);
    profile.value = data;
    auth.setUser(data);
    ElMessage.success('头像已更新');
  } catch {
    /* 已提示 */
  } finally {
    uploadingAvatar.value = false;
  }
}

async function saveNickname() {
  if (nickname.value.trim() === profile.value.nickname) return;
  savingNickname.value = true;
  try {
    const data = await updateNickname(nickname.value.trim());
    profile.value = data;
    nickname.value = data.nickname;
    auth.setUser(data);
    ElMessage.success('昵称修改成功');
  } catch {
    /* 已提示 */
  } finally {
    savingNickname.value = false;
  }
}

async function saveBio() {
  savingBio.value = true;
  try {
    const data = await updateProfile(bio.value);
    profile.value = data;
    auth.setUser(data);
    ElMessage.success('简介已更新');
  } catch {
    /* 已提示 */
  } finally {
    savingBio.value = false;
  }
}

async function savePassword() {
  if (!pwdFormRef.value) return;
  try {
    await pwdFormRef.value.validate();
  } catch {
    return;
  }
  savingPassword.value = true;
  try {
    await updatePassword({ oldPassword: pwdForm.oldPassword, newPassword: pwdForm.newPassword });
    ElMessage.success('密码已修改，请重新登录');
    auth.logout();
    router.replace('/login');
  } catch {
    /* 已提示 */
  } finally {
    savingPassword.value = false;
  }
}

async function requestDeactivate() {
  try {
    await ElMessageBox.confirm(
      '账号将进入 30 天冷静期，期间登录会自动撤销注销申请。冷静期结束后，账号将无法登录，公开作品署名会显示为「已注销用户」。确定申请注销吗？',
      '注销账号',
      { confirmButtonText: '确认申请', cancelButtonText: '取消', type: 'error' }
    );
  } catch {
    return;
  }
  const data = await deactivate();
  profile.value = data;
  ElMessage.success('注销申请已提交');
}

async function cancelDeactivateHandler() {
  const data = await cancelDeactivate();
  profile.value = data;
  ElMessage.success('已撤销注销申请');
}

onMounted(load);
</script>

<style scoped>
.settings-grid {
  display: grid;
  grid-template-columns: 1.2fr 1fr;
  gap: 22px;
  align-items: start;
}

.card-title {
  margin: 0 0 18px;
  font-size: 15px;
  font-weight: 600;
}

.avatar-row {
  display: flex;
  align-items: center;
  gap: 16px;
}

.avatar-actions {
  display: flex;
  flex-direction: column;
  gap: 6px;
  align-items: flex-start;
}

.field-block {
  margin-bottom: 20px;
}

.field-block > label {
  display: block;
  font-size: 13px;
  color: var(--yy-text-2);
  margin-bottom: 8px;
}

.field-head {
  display: flex;
  align-items: center;
  gap: 10px;
  justify-content: space-between;
  margin-bottom: 8px;
}

.field-head label {
  font-size: 13px;
  color: var(--yy-text-2);
}

.lock-hint {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: #b07a1c;
}

.inline-form {
  display: flex;
  gap: 8px;
}

.field-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 8px;
}

.resolved-tag {
  margin-left: 8px;
  padding: 1px 6px;
  border-radius: 4px;
  background: rgba(103, 194, 58, 0.14);
  color: #3f9c2b;
  font-size: 10px;
  font-weight: 500;
}

.tag-editor {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 999px;
  border: 1px solid var(--yy-line);
  color: var(--yy-text-2);
  font-size: 12px;
}

.tag-chip button {
  border: none;
  background: none;
  color: var(--yy-text-3);
  cursor: pointer;
  padding: 0;
}

.social-placeholder {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 18px;
  margin-top: 14px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px dashed var(--yy-line);
  color: var(--yy-text-2);
  font-size: 12.5px;
}

.social-count {
  color: var(--yy-text-2);
  font-size: 12px;
  text-decoration: none;
}

.social-count:hover {
  color: var(--yy-accent);
}

.account-meta {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  font-size: 11px;
  color: var(--yy-text-3);
  flex-wrap: wrap;
  margin-top: 8px;
}

.danger-zone h4 {
  margin: 0 0 8px;
  font-size: 13.5px;
  color: #d9455c;
}

.deactivate-pending {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 10px;
  background: rgba(217, 105, 92, 0.08);
  border: 1px solid rgba(217, 105, 92, 0.25);
  margin-top: 12px;
}

.deactivate-pending .el-icon {
  color: var(--yy-danger);
  font-size: 18px;
}

.deactivate-pending strong {
  font-size: 12.5px;
}

.deactivate-pending p {
  margin: 4px 0 0;
  font-size: 11px;
  color: var(--yy-text-3);
}

.social-settings {
  margin-top: 18px;
}

.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 0;
  border-bottom: 1px solid var(--yy-line);
}

.setting-row strong {
  font-size: 13px;
}

.setting-row p {
  margin: 3px 0 0;
  color: var(--yy-text-3);
  font-size: 11px;
}

.blacklist-row,
.penalty-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 0;
}

.blacklist-user {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--yy-text);
  font-size: 12px;
}

.penalty-row strong {
  font-size: 12px;
}

.penalty-row p {
  margin: 3px 0 0;
  color: var(--yy-text-3);
  font-size: 11px;
}

@media (max-width: 900px) {
  .settings-grid {
    grid-template-columns: 1fr;
  }
}
.my-reports-link {
  display: inline-block;
  margin-top: 12px;
  font-size: 12px;
  color: var(--yy-accent);
  text-decoration: none;
}
</style>
