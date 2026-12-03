<template>
  <section v-if="enabled" class="section-card creator-quiz">
    <div class="quiz-head">
      <div>
        <h3>答题挑战</h3>
        <p>听 15 秒作品片段，回答创作者准备的问题。答对答错只在当前页面反馈，不公开成绩，不排名。</p>
      </div>
      <div class="head-actions">
        <el-tag v-if="isOwner && stats" effect="plain">正确率 {{ stats.rate }}% · {{ stats.correct }}/{{ stats.total }}</el-tag>
        <el-button v-if="isOwner" size="small" type="primary" plain @click="openCreate">出题</el-button>
      </div>
    </div>

    <div v-if="loading" class="quiz-loading"><el-skeleton :rows="3" animated /></div>
    <template v-else>
      <div v-if="!quizzes.length" class="quiz-empty">
        {{ isOwner ? '还没有题目，为你的作品准备一道互动题吧。' : '创作者还没有准备题目，先听听作品吧。' }}
      </div>

      <div v-else-if="isOwner" class="owner-list">
        <article v-for="item in quizzes" :key="item.quizId" class="owner-row">
          <div class="owner-question">
            <strong>{{ item.question }}</strong>
            <div class="option-line">
              <span v-for="(option, index) in item.options" :key="index" :class="{ correct: index === item.correctIndex }">
                {{ String.fromCharCode(65 + index) }}. {{ option }}
              </span>
            </div>
          </div>
          <div class="row-actions">
            <el-button size="small" text @click="openEdit(item)">编辑</el-button>
            <el-button size="small" text type="danger" @click="remove(item)">删除</el-button>
          </div>
        </article>
      </div>

      <div v-else-if="current" class="quiz-play">
        <div class="progress-row">
          <span>第 {{ index + 1 }} / {{ quizzes.length }} 题</span>
          <el-progress :percentage="Math.round(((index + (feedback ? 1 : 0)) / quizzes.length) * 100)" :show-text="false" />
          <button type="button" class="report-link" @click="report(current)">举报题目</button>
        </div>
        <button type="button" class="listen-card" @click="playClip">
          <span class="listen-button"><el-icon><VideoPlay /></el-icon> 播放 15 秒片段</span>
          <small>片段来自当前作品的试听音频</small>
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
          {{ feedback.correct ? '答对了，创作者会收到一条轻量互动提醒。' : `这次没答对，正确答案是 ${String.fromCharCode(65 + feedback.correctIndex)}。` }}
        </p>
        <div class="quiz-actions">
          <el-button v-if="feedback" size="small" @click="nextQuestion">
            {{ index + 1 >= quizzes.length ? '重新看看' : '下一题' }}
          </el-button>
        </div>
      </div>
    </template>

    <el-dialog v-model="dialogVisible" :title="editingId ? '编辑题目' : '为作品出题'" width="560px">
      <el-form label-position="top">
        <el-form-item label="题干">
          <el-input v-model="form.question" maxlength="200" show-word-limit placeholder="例如：这段旋律的情绪更接近哪一种？" />
        </el-form-item>
        <el-form-item v-for="(_, optionIndex) in form.options" :key="optionIndex" :label="`选项 ${String.fromCharCode(65 + optionIndex)}`">
          <el-input v-model="form.options[optionIndex]" maxlength="80" show-word-limit />
        </el-form-item>
        <el-form-item label="正确答案">
          <el-radio-group v-model="form.correctIndex">
            <el-radio-button v-for="(_, optionIndex) in form.options" :key="optionIndex" :value="optionIndex">
              {{ String.fromCharCode(65 + optionIndex) }}
            </el-radio-button>
          </el-radio-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存题目</el-button>
      </template>
    </el-dialog>
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { VideoPlay } from '@element-plus/icons-vue';
import { useSiteStore } from '@/store/site';
import { usePlayerStore } from '@/store/player';
import { createReport } from '@/api/report';
import {
  listCreatorQuiz,
  createCreatorQuiz,
  updateCreatorQuiz,
  deleteCreatorQuiz,
  answerCreatorQuiz,
  getCreatorQuizStats,
} from '@/api/v027';

const props = defineProps({
  demoId: { type: [String, Number], required: true },
  demoTitle: { type: String, default: '' },
  isOwner: { type: Boolean, default: false },
});
const site = useSiteStore();
const player = usePlayerStore();
const enabled = computed(() => site.features.CREATOR_QUIZ !== false);
const loading = ref(true);
const quizzes = ref([]);
const stats = ref(null);
const index = ref(0);
const feedback = ref(null);
const submitting = ref(false);
const dialogVisible = ref(false);
const editingId = ref(null);
const saving = ref(false);
const form = ref({ question: '', options: ['', '', '', ''], correctIndex: 0 });
let clipTimer = null;

const current = computed(() => quizzes.value[index.value] || null);

async function load() {
  if (!enabled.value) return;
  loading.value = true;
  try {
    const data = await listCreatorQuiz(props.demoId);
    quizzes.value = data.list || [];
    if (props.isOwner) {
      stats.value = await getCreatorQuizStats(props.demoId).catch(() => null);
    } else {
      index.value = 0;
      feedback.value = null;
    }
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
    demoId: -Number(current.value.quizId),
    title: props.demoTitle || '答题片段',
    audioUrl: current.value.audioUrl,
    coverUrl: '',
    duration: current.value.clipSeconds || 15,
    author: { nickname: '隐藏创作者' },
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
    const data = await answerCreatorQuiz(props.demoId, current.value.quizId, optionIndex);
    feedback.value = { ...data, selectedIndex: optionIndex };
    player.pause();
  } catch (err) {
    ElMessage.warning(err.message || '提交答案失败');
  } finally {
    submitting.value = false;
  }
}

function nextQuestion() {
  feedback.value = null;
  index.value = (index.value + 1) % quizzes.value.length;
}

function openCreate() {
  editingId.value = null;
  form.value = { question: '', options: ['', '', '', ''], correctIndex: 0 };
  dialogVisible.value = true;
}

function openEdit(item) {
  editingId.value = item.quizId;
  form.value = {
    question: item.question,
    options: [...item.options],
    correctIndex: Number(item.correctIndex ?? 0),
  };
  dialogVisible.value = true;
}

async function save() {
  if (!form.value.question.trim() || form.value.options.some((item) => !String(item).trim())) {
    ElMessage.warning('把题干和 4 个选项都填上');
    return;
  }
  saving.value = true;
  try {
    if (editingId.value) await updateCreatorQuiz(props.demoId, editingId.value, form.value);
    else await createCreatorQuiz(props.demoId, form.value);
    ElMessage.success(editingId.value ? '题目已更新' : '题目已添加');
    dialogVisible.value = false;
    await load();
  } catch {
    /* 已提示 */
  } finally {
    saving.value = false;
  }
}

async function remove(item) {
  try {
    await ElMessageBox.confirm('删除后用户将不能再回答这道题，确定吗？', '删除题目', { type: 'warning' });
  } catch { return; }
  await deleteCreatorQuiz(props.demoId, item.quizId);
  ElMessage.success('题目已删除');
  await load();
}

async function report(item) {
  try {
    const { value } = await ElMessageBox.prompt('可以补充说明问题，我们会人工复核。', '举报题目', {
      inputPlaceholder: '补充说明（选填）',
      inputValue: '',
      confirmButtonText: '提交举报',
      cancelButtonText: '取消',
    });
    await createReport({ targetType: 9, targetId: item.quizId, reason: '其他', description: value || '' });
    ElMessage.success('收到你的反馈，我们会尽快处理');
  } catch { /* 取消或已提示 */ }
}

watch(() => props.demoId, load);
onMounted(load);
onUnmounted(() => { clearTimeout(clipTimer); player.pause(); });
</script>

<style scoped>
.creator-quiz { margin-top: 18px; }
.quiz-head { display: flex; justify-content: space-between; gap: 18px; align-items: flex-start; margin-bottom: 16px; }
.quiz-head h3 { margin: 0 0 6px; }
.quiz-head p { margin: 0; color: var(--yy-ink-3); font-size: 12px; line-height: 1.7; }
.head-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
.quiz-loading, .quiz-empty { padding: 22px; border-radius: 12px; background: var(--yy-bg-soft); color: var(--yy-ink-3); font-size: 13px; }
.owner-row { display: flex; justify-content: space-between; gap: 12px; padding: 14px 0; border-bottom: 1px solid var(--yy-line); }
.owner-row:last-child { border-bottom: 0; }
.owner-question strong { font-size: 14px; }
.option-line { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.option-line span { padding: 3px 8px; border-radius: 999px; background: var(--yy-bg-soft); color: var(--yy-ink-3); font-size: 11px; }
.option-line span.correct { color: #188a6a; background: rgba(79, 179, 107, 0.13); }
.row-actions { display: flex; align-items: center; flex-shrink: 0; }
.progress-row { display: flex; align-items: center; gap: 12px; color: var(--yy-ink-3); font-size: 12px; }
.progress-row .el-progress { flex: 1; }
.report-link { border: 0; background: none; color: var(--yy-ink-3); cursor: pointer; font-size: 11px; }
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
.answer-hint.right { color: #3f9c2b; }
.answer-hint.wrong { color: #d34c5d; }
.quiz-actions { display: flex; justify-content: flex-end; margin-top: 14px; }
@media (max-width: 680px) {
  .quiz-head, .owner-row { flex-direction: column; }
  .head-actions { flex-wrap: wrap; }
  .option-grid { grid-template-columns: 1fr; }
}
</style>
