<template>
  <div>
    <div v-if="loading" class="section-card"><el-skeleton :rows="6" animated /></div>
    <template v-else-if="activity">
      <div class="page-heading">
        <div>
          <h2>{{ activity.title }}</h2>
          <p>{{ activity.intro }}</p>
        </div>
        <span class="status-chip" :class="`s${activity.status}`">{{ STATUS[activity.status] }}</span>
      </div>

      <div class="section-card relay-meta">
        <div class="progress-block">
          <div class="progress-head"><strong>{{ activity.barsCurrent }} / {{ activity.barsTotal }} 棒</strong><span>{{ activity.progress }}%</span></div>
          <el-progress :percentage="activity.progress" :show-text="false" :stroke-width="8" />
        </div>
        <div class="meta-item"><span>发起</span><strong>{{ activity.owner.nickname }}</strong></div>
        <div class="meta-item"><span>参与</span><strong>{{ activity.participantCount }} 人</strong></div>
        <div class="meta-item"><span>时间</span><strong>{{ formatDateTime(activity.startAt) }} — {{ formatDateTime(activity.endAt) }}</strong></div>
      </div>

      <div v-if="activity.rules" class="section-card rules-card"><strong>接力规则</strong><p>{{ activity.rules }}</p></div>

      <div class="section-card action-card">
        <template v-if="activity.canManage">
          <span class="form-hint">你是发起方，可切换接力状态。</span>
          <el-button v-if="activity.status === 0" size="small" @click="setStatus(1)">开始接力</el-button>
          <el-button v-if="activity.status === 1" size="small" @click="setStatus(2)">提前完结</el-button>
          <el-button v-if="[1, 2].includes(activity.status)" size="small" type="warning" plain @click="setStatus(3)">归档</el-button>
        </template>
        <template v-else-if="!activity.joined && [0, 1].includes(activity.status)">
          <span class="form-hint">报名后按顺序提交一棒，提交后不可修改。</span>
          <el-button size="small" type="primary" @click="join">报名参与</el-button>
        </template>
        <template v-else-if="activity.joined">
          <span class="form-hint">你排在第 {{ activity.myQueue }} 棒。{{ activity.canSubmit ? '现在轮到你提交。' : '还没轮到你，可以先听前面的片段。' }}</span>
          <template v-if="activity.canSubmit">
            <input class="file-input" type="file" accept=".mp3,.wav,.flac" @change="pickFile" />
            <el-input v-model="note" maxlength="500" show-word-limit placeholder="这一段想说的话（选填）" class="note-input" />
            <el-button size="small" type="primary" :loading="submitting" :disabled="!file" @click="submitSegment">提交第 {{ activity.myQueue }} 棒</el-button>
          </template>
        </template>
      </div>

      <div class="section-card">
        <div class="list-heading"><h3>接力时间线</h3><span class="muted">按提交顺序展示，不做评选</span></div>
        <EmptyState v-if="!segments.length" title="还没有片段" description="等第一棒开始，或者先报名参与" />
        <div v-else class="timeline">
          <article v-for="segment in segments" :key="segment.segmentId" class="segment">
            <div class="bar-no">{{ segment.barNo }}</div>
            <div class="segment-body">
              <div class="segment-head">
                <router-link :to="`/creator/${segment.creator.userId}`" class="creator-link">
                  <el-avatar :size="26" :src="fileUrl(segment.creator.avatar)" alt="创作者头像" />
                  {{ segment.creator.nickname }}
                </router-link>
                <span class="muted">{{ formatDateTime(segment.createdAt) }}</span>
              </div>
              <p v-if="segment.note" class="segment-note">{{ segment.note }}</p>
              <div class="segment-foot">
                <el-button size="small" round @click="playSegment(segment)"><el-icon><VideoPlay /></el-icon> 播放片段</el-button>
                <span class="muted">{{ formatDuration(segment.duration) }}</span>
                <button type="button" class="report-link" @click="reportSegment(segment)">举报</button>
              </div>
            </div>
          </article>
        </div>
      </div>

      <div class="copyright-note">所有片段版权归各自创作者所有，接力仅做展示聚合；禁止未经授权商用。</div>
      <div class="back-row"><el-button text @click="$router.push(activity.communityId ? `/relays?communityId=${activity.communityId}` : '/relays')">返回接力列表</el-button></div>
    </template>
    <EmptyState v-else title="接力不存在" description="它可能已被归档或删除" />
  </div>
</template>

<script setup>
import { onMounted, onUnmounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { VideoPlay } from '@element-plus/icons-vue';
import EmptyState from '@/components/EmptyState.vue';
import { usePlayerStore } from '@/store/player';
import { getRelay, joinRelay, submitRelaySegment, updateRelayStatus } from '@/api/v027';
import { createReport } from '@/api/report';
import { fileUrl } from '@/utils/media';
import { formatDateTime, formatDuration } from '@/utils/format';

const route = useRoute();
const player = usePlayerStore();
const loading = ref(true);
const activity = ref(null);
const segments = ref([]);
const file = ref(null);
const note = ref('');
const submitting = ref(false);
const STATUS = { 0: '招募中', 1: '进行中', 2: '已完结', 3: '已归档' };

async function load() {
  loading.value = true;
  try {
    const data = await getRelay(route.params.id);
    activity.value = data.activity;
    segments.value = data.segments || [];
  } catch {
    activity.value = null;
  } finally {
    loading.value = false;
  }
}

function pickFile(event) { file.value = event.target.files?.[0] || null; }

function playSegment(segment) {
  player.playAll([{
    demoId: -Number(segment.segmentId) - 200000,
    title: `接力第 ${segment.barNo} 棒 · ${segment.creator.nickname}`,
    audioUrl: segment.audioUrl,
    coverUrl: '',
    duration: segment.duration,
    author: { nickname: segment.creator.nickname },
    isAvailable: true,
    reportable: false,
  }]);
}

async function join() {
  await joinRelay(activity.value.id);
  ElMessage.success('报名成功，等轮到你时就可以提交');
  await load();
}

async function submitSegment() {
  if (!file.value) return;
  submitting.value = true;
  try {
    await submitRelaySegment(activity.value.id, { audio: file.value, note: note.value.trim() });
    ElMessage.success('这一棒已提交');
    file.value = null;
    note.value = '';
    await load();
  } catch {
    /* 已提示 */
  } finally {
    submitting.value = false;
  }
}

async function setStatus(status) {
  try {
    await ElMessageBox.confirm(`确定把接力切换为「${STATUS[status]}」吗？`, '切换状态', { type: 'warning' });
  } catch { return; }
  await updateRelayStatus(activity.value.id, status);
  ElMessage.success('接力状态已更新');
  await load();
}

async function reportSegment(segment) {
  try {
    const { value } = await ElMessageBox.prompt('可以补充说明问题，我们会人工复核。', '举报接力片段', {
      inputPlaceholder: '补充说明（选填）', inputValue: '', confirmButtonText: '提交举报', cancelButtonText: '取消',
    });
    await createReport({ targetType: 10, targetId: segment.segmentId, reason: '其他', description: value || '' });
    ElMessage.success('收到你的反馈，我们会尽快处理');
  } catch { /* 取消或已提示 */ }
}

onMounted(load);
onUnmounted(() => player.pause());
</script>

<style scoped>
.status-chip { padding: 4px 12px; border-radius: 999px; background: rgba(108, 92, 231, 0.12); color: #6c5ce7; font-size: 12px; }
.status-chip.s0 { color: #9a7b2e; background: #fff6df; }
.status-chip.s2 { color: #188a6a; background: rgba(79, 179, 107, 0.13); }
.status-chip.s3 { color: #8b91a2; background: #f1f3f8; }
.relay-meta { display: grid; grid-template-columns: 1.5fr 1fr 1fr 1.5fr; gap: 18px; align-items: center; }
.progress-head { display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 12px; color: var(--yy-ink-3); }
.progress-head strong { color: var(--yy-ink); }
.meta-item span, .meta-item strong { display: block; font-size: 11px; }
.meta-item span { color: var(--yy-ink-3); margin-bottom: 5px; }
.meta-item strong { font-size: 12px; }
.rules-card p { margin: 8px 0 0; color: var(--yy-ink-3); font-size: 13px; line-height: 1.8; }
.action-card { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.file-input { width: 100%; padding: 8px; border: 1px dashed var(--yy-line); border-radius: 8px; }
.note-input { width: 100%; }
.list-heading { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; margin-bottom: 12px; }
.list-heading h3 { margin: 0; }
.timeline { display: grid; gap: 0; }
.segment { display: flex; gap: 14px; padding: 16px 0; border-bottom: 1px solid var(--yy-line); }
.segment:last-child { border-bottom: 0; }
.bar-no { width: 34px; height: 34px; flex-shrink: 0; border-radius: 50%; display: grid; place-items: center; background: rgba(108, 92, 231, 0.12); color: #6c5ce7; font-weight: 600; }
.segment-body { flex: 1; min-width: 0; }
.segment-head, .segment-foot { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.creator-link { display: inline-flex; align-items: center; gap: 6px; color: var(--yy-ink); text-decoration: none; font-size: 13px; }
.segment-note { margin: 8px 0; color: var(--yy-ink-2); font-size: 13px; line-height: 1.7; }
.report-link { border: 0; background: none; color: var(--yy-ink-3); cursor: pointer; font-size: 11px; }
.copyright-note { margin-top: 14px; padding: 12px 14px; border-radius: 10px; background: #fff8e9; color: #8a6a2d; font-size: 11px; line-height: 1.6; }
.back-row { margin-top: 12px; }
@media (max-width: 767px) { .relay-meta { grid-template-columns: 1fr 1fr; } }
</style>
