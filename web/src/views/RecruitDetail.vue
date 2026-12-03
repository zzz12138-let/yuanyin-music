<template>
  <div v-if="recruit" class="page-wrap narrow">
    <div class="recruit-detail">
      <div class="detail-head">
        <div>
          <span class="status" :class="`s${recruit.status}`">{{ statusLabel(recruit.status) }}</span>
          <span v-if="recruit.stale" class="stale">招募可能已结束</span>
        </div>
        <router-link :to="`/creator/${recruit.author.userId}`" class="author">
          <el-avatar :size="28" :src="fileUrl(recruit.author.avatar)" alt="用户头像" />
          <span>{{ recruit.author.nickname }}</span>
        </router-link>
      </div>

      <h1>{{ recruit.title }}</h1>
      <div v-if="recruit.tags?.length" class="tags">
        <span v-for="tag in recruit.tags" :key="tag">{{ tag }}</span>
      </div>
      <p class="content">{{ recruit.content }}</p>
      <div v-if="recruit.images?.length" class="images">
        <img v-for="(img, index) in recruit.images" :key="index" :src="img" alt="招募相关图片" />
      </div>

      <div v-if="resultList.length || (recruit.isOwner && recruit.status === 3)" class="result-demo">
        <div class="result-head">
          <span class="result-label">协作成品</span>
          <el-button v-if="recruit.isOwner && recruit.status === 3" link size="small" @click="openResults">管理关联作品</el-button>
        </div>
        <div v-for="item in resultList" :key="item.demoId" class="demo-card" :class="{ muted: item.available === false }">
          <img v-if="item.coverUrl" :src="item.coverUrl" alt="招募相关图片" />
          <div class="demo-info">
            <strong>{{ item.title }}</strong>
            <small>{{ item.available === false ? '作品已失效或设为私密' : '联合创作完成' }}</small>
          </div>
          <el-button size="small" round :disabled="item.available === false" @click="playDemo(item)">播放</el-button>
          <router-link v-if="item.available !== false" :to="`/demo/${item.demoId}`" class="demo-link">详情</router-link>
        </div>
        <p v-if="!resultList.length" class="muted">还没有关联协作成品。</p>
      </div>

      <el-dialog v-model="resultsVisible" title="关联协作成品" width="520px">
        <p class="muted">只能选择你自己的公开作品，最多 9 首。</p>
        <el-checkbox-group v-model="selectedResultIds" class="result-picker">
          <el-checkbox v-for="demo in recruit.ownerDemos" :key="demo.demoId" :value="demo.demoId">
            {{ demo.title }}
          </el-checkbox>
        </el-checkbox-group>
        <template #footer>
          <el-button @click="resultsVisible = false">取消</el-button>
          <el-button type="primary" :loading="savingResults" @click="saveResults">保存</el-button>
        </template>
      </el-dialog>

      <div v-if="recruit.ownerDemos?.length" class="owner-works">
        <div class="section-heading">
          <h3>发布者其他作品</h3>
          <span class="muted">先听听 TA 的声音</span>
        </div>
        <div class="owner-grid">
          <div v-for="demo in recruit.ownerDemos" :key="demo.demoId" class="owner-card">
            <img v-if="demo.coverUrl" :src="demo.coverUrl" alt="招募相关图片" />
            <div>
              <strong>{{ demo.title }}</strong>
              <small>{{ demo.playCount || 0 }} 次播放</small>
            </div>
            <el-button size="small" round @click="playDemo(demo)">播放</el-button>
          </div>
        </div>
      </div>

      <div class="actions">
        <el-button v-if="!isOwner && recruit.status === 1" type="primary" round @click="applyVisible = true">申请合作</el-button>
        <template v-if="isOwner">
          <router-link :to="`/recruit/${recruit.recruitId}/edit`"><el-button round>编辑</el-button></router-link>
          <el-button v-if="recruit.status === 1" round @click="setStatus(2)">标记招满</el-button>
          <el-button v-if="recruit.status !== 3" round @click="finish">标记完结</el-button>
          <el-button v-if="recruit.status !== 1" round @click="reactivate">重新开放</el-button>
          <el-button type="danger" plain round @click="remove">删除</el-button>
        </template>
        <el-button v-if="!isOwner" link @click="reportVisible = true">举报</el-button>
      </div>

      <CommentSection :target-type="3" :target-id="recruit.recruitId" :can-manage="isOwner" />
    </div>

    <el-dialog v-model="applyVisible" title="申请合作" width="460px">
      <el-input v-model="applyContent" type="textarea" :rows="4" maxlength="300" show-word-limit placeholder="简单介绍你的想法或能负责的部分" />
      <p class="dialog-tip">提交后会以私信发送给创作者，并标记为「招募申请」。</p>
      <template #footer>
        <el-button @click="applyVisible = false">取消</el-button>
        <el-button type="primary" :loading="applying" @click="apply">发送申请</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="reportVisible" title="举报招募" width="440px">
      <el-select v-model="reportReason" placeholder="选择违规类型" style="width: 100%">
        <el-option v-for="item in REASONS" :key="item" :label="item" :value="item" />
      </el-select>
      <el-input v-model="reportDescription" type="textarea" :rows="3" maxlength="300" show-word-limit placeholder="补充说明（选填）" style="margin-top: 14px" />
      <template #footer>
        <el-button @click="reportVisible = false">取消</el-button>
        <el-button type="primary" :loading="reporting" @click="submitReport">提交举报</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  applyRecruit,
  deleteRecruit,
  getRecruit,
  reactivateRecruit,
  setRecruitStatus,
  setRecruitResults,
} from '@/api/recruit';
import { createReport } from '@/api/report';
import { getDemo } from '@/api/demo';
import { usePlayerStore } from '@/store/player';
import { useAuthStore } from '@/store/auth';
import CommentSection from '@/components/CommentSection.vue';
import { fileUrl } from '@/utils/media';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const player = usePlayerStore();
const recruit = ref(null);
const resultsVisible = ref(false);
const selectedResultIds = ref([]);
const savingResults = ref(false);
const applyVisible = ref(false);
const applyContent = ref('');
const applying = ref(false);
const reportVisible = ref(false);
const reportReason = ref('');
const reportDescription = ref('');
const reporting = ref(false);
const REASONS = ['色情低俗', '抄袭侵权', '人身攻击', '违法违规', '垃圾广告', '其他'];

const isOwner = computed(() => recruit.value?.isOwner);

async function playDemo(demo) {
  if (player.current?.demoId === demo.demoId) {
    player.toggle();
    return;
  }
  const data = await getDemo(demo.demoId);
  player.playDemo(data);
}
const resultList = computed(() => {
  if (recruit.value?.results?.length) return recruit.value.results;
  return recruit.value?.resultDemo ? [{ ...recruit.value.resultDemo, available: true }] : [];
});

function openResults() {
  selectedResultIds.value = resultList.value.map((item) => item.demoId);
  resultsVisible.value = true;
}

async function saveResults() {
  savingResults.value = true;
  try {
    await setRecruitResults(recruit.value.recruitId, selectedResultIds.value);
    ElMessage.success('协作成品已更新');
    resultsVisible.value = false;
    await load();
  } finally {
    savingResults.value = false;
  }
}

function statusLabel(value) {
  return { 1: '招募中', 2: '已招满', 3: '已完结' }[value] || '';
}

async function load() {
  recruit.value = await getRecruit(route.params.id);
}

async function apply() {
  applying.value = true;
  try {
    await applyRecruit(recruit.value.recruitId, applyContent.value.trim());
    ElMessage.success('申请已发送，去私信里继续聊吧');
    applyVisible.value = false;
    applyContent.value = '';
  } finally {
    applying.value = false;
  }
}

async function setStatus(status) {
  await setRecruitStatus(recruit.value.recruitId, status);
  ElMessage.success(status === 2 ? '已标记招满' : '状态已更新');
  await load();
}

async function finish() {
  await setRecruitStatus(recruit.value.recruitId, 3);
  ElMessage.success('已标记完结，可以关联协作成品了');
  await load();
  openResults();
}

async function reactivate() {
  await reactivateRecruit(recruit.value.recruitId);
  ElMessage.success('招募已重新开放');
  await load();
}

async function remove() {
  try {
    await ElMessageBox.confirm('删除后立即永久生效，确定删除吗？', '删除招募', { type: 'warning' });
  } catch {
    return;
  }
  await deleteRecruit(recruit.value.recruitId);
  ElMessage.success('招募已删除');
  router.push('/recruits');
}

async function submitReport() {
  if (!reportReason.value) {
    ElMessage.warning('先选择违规类型');
    return;
  }
  reporting.value = true;
  try {
    await createReport({
      targetType: 6,
      targetId: recruit.value.recruitId,
      reason: reportReason.value,
      description: reportDescription.value.trim(),
    });
    ElMessage.success('收到你的反馈');
    reportVisible.value = false;
  } finally {
    reporting.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.recruit-detail {
  padding: 22px;
  border-radius: 17px;
  background: var(--yy-bg-soft);
  border: 1px solid var(--yy-line);
}

.detail-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.status {
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 10px;
  background: rgba(255, 255, 255, 0.07);
}

.status.s1 {
  background: rgba(89, 214, 166, 0.16);
  color: #7fe3b8;
}

.status.s2 {
  background: rgba(255, 196, 92, 0.16);
  color: #ffd08a;
}

.status.s3 {
  background: rgba(160, 160, 180, 0.16);
  color: #b6b6c8;
}

.stale {
  margin-left: 8px;
  color: var(--yy-text-3);
  font-size: 10px;
}

.author {
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--yy-text);
  font-size: 12px;
}

h1 {
  margin: 16px 0 8px;
  font-size: 24px;
}

.tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.tags span {
  font-size: 10px;
  padding: 2px 7px;
  border-radius: 5px;
  background: rgba(167, 139, 250, 0.12);
  color: #b7a5ff;
}

.content {
  margin: 18px 0;
  line-height: 1.9;
  white-space: pre-wrap;
}

.images {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 8px;
}

.images img {
  width: 100%;
  height: 170px;
  object-fit: cover;
  border-radius: 10px;
}

.actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  align-items: center;
  margin-top: 20px;
}

.dialog-tip {
  margin: 8px 0 0;
  color: var(--yy-text-3);
  font-size: 12px;
}
.result-demo { margin-top: 18px; display: flex; flex-direction: column; gap: 8px; }
.result-head { display: flex; align-items: center; justify-content: space-between; }
.demo-card.muted { opacity: 0.55; }
.result-picker { display: flex; flex-direction: column; gap: 8px; max-height: 320px; overflow: auto; margin-top: 10px; }
.result-label { font-size: 12px; color: var(--yy-text-3); }
.demo-card, .owner-card { display: flex; align-items: center; gap: 10px; margin-top: 8px; padding: 10px; border: 1px solid var(--yy-line); border-radius: 12px; background: var(--yy-bg-soft); }
.demo-card img, .owner-card img { width: 44px; height: 44px; border-radius: 8px; object-fit: cover; }
.demo-info, .owner-card > div { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
.demo-info strong, .owner-card strong { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.demo-info small, .owner-card small { font-size: 11px; color: var(--yy-text-3); }
.demo-link { font-size: 12px; color: var(--yy-text-3); }
.owner-works { margin-top: 26px; }
.section-heading { display: flex; align-items: baseline; gap: 10px; }
.owner-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
@media (max-width: 640px) { .owner-grid { grid-template-columns: 1fr; } }
</style>
