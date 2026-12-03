<template>
  <section v-if="enabled && status !== 3" class="section-card challenge-quiz">
    <div class="quiz-head">
      <div>
        <h3>活动答题</h3>
        <p>围绕本期投稿作品听片段答题。成绩只对自己可见，不设排名与奖励。</p>
      </div>
      <el-tag v-if="personal.total" effect="plain">个人最高 {{ personal.bestCorrect }}/{{ personal.total }}</el-tag>
    </div>

    <div v-if="loading" class="quiz-loading"><el-skeleton :rows="3" animated /></div>
    <div v-else-if="!quizzes.length" class="quiz-empty">管理员还没有配置活动题目，先去听听投稿吧。</div>
    <template v-else>
      <div v-if="finished" class="quiz-result">
        <strong>本轮答对 {{ correctCount }} / {{ quizzes.length }}</strong>
        <p>成绩仅你自己可见，不排名、不奖励。</p>
        <el-button size="small" @click="restart">再来一轮</el-button>
      </div>
      <div v-else-if="current" class="quiz-play">
        <div class="progress-row">
          <span>第 {{ index + 1 }} / {{ quizzes.length }} 题</span>
          <el-progress :percentage="Math.round(((index + (feedback ? 1 : 0)) / quizzes.length) * 100)" :show-text="false" />
          <button type="button" class="report-link" @click="reportQuiz">举报题目</button>
        </div>
        <button type="button" class="listen-card" @click="playClip">
          <span class="listen-button"><el-icon><VideoPlay /></el-icon> 播放 15 秒片段</span>
          <small>片段来自活动投稿作品</small>
        </button>
        <h4 class="question-title">{{ current.question }}</h4>
        <div class="option-grid">
          <button
            v-for="(option, optionIndex) in current.options"
            :key="optionIndex"
            type="button"
            class="option-button"
            :class="optionClass(optionIndex)"
            :disabled="Boolean(feedback) || submitting"
            @click="choose(optionIndex)"
          >
            <span class="option-index">{{ String.fromCharCode(65 + optionIndex) }}</span>{{ option }}
          </button>
        </div>
        <p v-if="feedback" class="answer-hint" :class="feedback.correct ? 'right' : 'wrong'">
          {{ feedback.correct ? '答对了，继续下一题。' : `这次没答对，正确答案是 ${String.fromCharCode(65 + feedback.correctIndex)}。` }}
        </p>
        <div class="quiz-actions">
          <el-button v-if="feedback" size="small" @click="nextQuestion">下一题</el-button>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { VideoPlay } from '@element-plus/icons-vue';
import { useSiteStore } from '@/store/site';
import { usePlayerStore } from '@/store/player';
import { getChallengeQuiz, answerChallengeQuiz } from '@/api/v027';
import { createReport } from '@/api/report';

const props = defineProps({
  challengeId: { type: [String, Number], required: true },
  status: { type: Number, default: 1 },
});
const site = useSiteStore();
const player = usePlayerStore();
const enabled = computed(() => site.features.CHALLENGE_QUIZ !== false);
const loading = ref(true);
const quizzes = ref([]);
const personal = ref({ bestCorrect: 0, total: 0, attempted: 0 });
const index = ref(0);
const feedback = ref(null);
const submitting = ref(false);
const finished = ref(false);
const correctCount = ref(0);
let clipTimer = null;
const current = computed(() => quizzes.value[index.value] || null);

async function load() {
  if (!enabled.value) return;
  loading.value = true;
  try {
    const data = await getChallengeQuiz(props.challengeId);
    quizzes.value = data.list || [];
    personal.value = data.personal || { bestCorrect: 0, total: quizzes.value.length, attempted: 0 };
    index.value = 0;
    feedback.value = null;
    finished.value = false;
    correctCount.value = 0;
  } catch {
    quizzes.value = [];
  } finally {
    loading.value = false;
  }
}

function playClip() {
  if (!current.value) return;
  clearTimeout(clipTimer);
  player.playAll([{
    demoId: -Number(current.value.quizId) - 100000,
    title: '活动答题片段',
    audioUrl: current.value.audioUrl,
    coverUrl: '',
    duration: current.value.clipSeconds || 15,
    author: { nickname: '活动投稿' },
    isAvailable: true,
    reportable: false,
  }]);
  clipTimer = setTimeout(() => player.pause(), (current.value.clipSeconds || 15) * 1000);
}

function optionClass(optionIndex) {
  if (!feedback.value) return '';
  if (optionIndex === feedback.value.correctIndex) return 'is-correct';
  if (feedback.value.selectedIndex === optionIndex) return 'is-wrong';
  return 'is-muted';
}

async function choose(optionIndex) {
  if (feedback.value || submitting.value) return;
  submitting.value = true;
  try {
    const data = await answerChallengeQuiz(props.challengeId, current.value.quizId, optionIndex);
    feedback.value = { ...data, selectedIndex: optionIndex };
    personal.value = data.personal || personal.value;
    if (data.correct) correctCount.value += 1;
    player.pause();
  } catch (err) {
    ElMessage.warning(err.message || '提交答案失败');
  } finally {
    submitting.value = false;
  }
}

function nextQuestion() {
  feedback.value = null;
  if (index.value + 1 >= quizzes.value.length) {
    finished.value = true;
    return;
  }
  index.value += 1;
}

async function reportQuiz() {
  if (!current.value) return;
  try {
    const { value } = await ElMessageBox.prompt('可以补充说明问题，我们会人工复核。', '举报题目', { inputPlaceholder: '补充说明（选填）', confirmButtonText: '提交举报', cancelButtonText: '取消' });
    await createReport({ targetType: 12, targetId: current.value.quizId, reason: '其他', description: value || '' });
    ElMessage.success('收到你的反馈，我们会尽快处理');
  } catch { /* 取消或已提示 */ }
}

function restart() {
  index.value = 0;
  feedback.value = null;
  finished.value = false;
  correctCount.value = 0;
}

watch(() => props.challengeId, load);
onMounted(load);
onUnmounted(() => { clearTimeout(clipTimer); player.pause(); });
</script>

<style scoped>
.challenge-quiz { margin-bottom: 16px; }
.quiz-head { display: flex; justify-content: space-between; gap: 18px; align-items: flex-start; margin-bottom: 16px; }
.quiz-head h3 { margin: 0 0 6px; }
.quiz-head p { margin: 0; color: var(--yy-ink-3); font-size: 12px; line-height: 1.7; }
.quiz-loading, .quiz-empty { padding: 22px; border-radius: 12px; background: var(--yy-bg-soft); color: var(--yy-ink-3); font-size: 13px; }
.progress-row { display: flex; align-items: center; gap: 12px; color: var(--yy-ink-3); font-size: 12px; }
.progress-row .el-progress { flex: 1; }
.listen-card { width: 100%; border: 0; border-radius: 16px; padding: 22px; margin: 16px 0; background: linear-gradient(135deg, rgba(108, 92, 231, 0.13), rgba(108, 92, 231, 0.03)); cursor: pointer; color: var(--yy-ink); }
.listen-button { display: inline-flex; align-items: center; gap: 6px; padding: 10px 18px; border-radius: 999px; color: #fff; background: #6c5ce7; }
.listen-card small { display: block; margin-top: 10px; color: var(--yy-ink-3); font-size: 11px; }
.question-title { margin: 8px 0 14px; font-size: 18px; }
.option-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.option-button { min-height: 54px; display: flex; align-items: center; gap: 10px; padding: 10px 14px; border: 1px solid var(--yy-line); border-radius: 12px; background: var(--yy-bg-soft); color: var(--yy-ink); cursor: pointer; text-align: left; font-size: 14px; }
.option-button:hover:not(:disabled) { border-color: #8d80ee; }
.option-button.is-correct { border-color: #4fb36b; background: rgba(79, 179, 107, 0.13); }
.option-button.is-wrong { border-color: #e05a6a; background: rgba(224, 90, 106, 0.13); }
.option-button.is-muted { opacity: 0.55; }
.option-index { width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; background: rgba(108, 92, 231, 0.12); color: #6c5ce7; font-size: 11px; flex-shrink: 0; }
.answer-hint { margin: 14px 0 0; font-size: 13px; }
.report-link { border: 0; background: none; color: var(--yy-ink-3); cursor: pointer; font-size: 11px; }
.answer-hint.right { color: #3f9c2b; }
.answer-hint.wrong { color: #d34c5d; }
.quiz-actions { display: flex; justify-content: flex-end; margin-top: 14px; }
.quiz-result { text-align: center; padding: 26px 12px; }
.quiz-result strong { font-size: 24px; }
.quiz-result p { color: var(--yy-ink-3); font-size: 12px; }
@media (max-width: 680px) { .quiz-head { flex-direction: column; } .option-grid { grid-template-columns: 1fr; } }
</style>
