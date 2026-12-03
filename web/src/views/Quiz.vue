<template>
  <div class="quiz-page">
    <div class="page-heading">
      <div>
        <h2>听歌识创作者</h2>
        <p>听 15 秒片段，猜猜这是谁的原创作品。纯娱乐，不排名、不奖励。</p>
      </div>
      <span class="feed-hint">只展示你自己的成绩</span>
    </div>

    <template v-if="!session">
      <section class="quiz-hero section-card">
        <div class="quiz-stats">
          <div><strong>{{ me.bestScore }}</strong><span>历史最高分</span></div>
          <div><strong>{{ me.bestStreak }}</strong><span>连续答对最高</span></div>
          <div><strong>{{ me.today ? `${me.today.score}/${me.today.total}` : '—' }}</strong><span>今日挑战</span></div>
        </div>
        <div class="mode-grid">
          <article class="mode-card daily">
            <span class="mode-badge">每日挑战</span>
            <h3>每天 5 题</h3>
            <p>每天 1 次，0 点刷新。记录当天成绩，不影响自由练习。</p>
            <el-button type="primary" round :disabled="me.participated" @click="startDaily">
              {{ me.participated ? '今日已完成' : '开始挑战' }}
            </el-button>
          </article>
          <article class="mode-card practice">
            <span class="mode-badge">自由练习</span>
            <h3>想听几轮都可以</h3>
            <p>不限次数、不记录正式成绩，适合熟悉作品和创作者。</p>
            <el-button round @click="startPractice">开始练习</el-button>
          </article>
          <article v-if="site.features.GUESS_NAME" class="mode-card practice">
            <span class="mode-badge">猜歌名</span>
            <h3>听片段猜作品</h3>
            <p>从四部公开作品中选出片段对应的作品名。</p>
            <el-button round @click="startTyped('guess_name')">开始猜歌名</el-button>
          </article>
          <article v-if="site.features.GUESS_CATEGORY" class="mode-card practice">
            <span class="mode-badge">猜分类</span>
            <h3>听片段猜类型</h3>
            <p>完整作品、片段草稿还是纯器乐？听完再判断。</p>
            <el-button round @click="startTyped('guess_category')">开始猜分类</el-button>
          </article>
        </div>
        <p class="quiz-rules">
          每个题目会从公开作品中随机抽取，创作者关闭「允许作品进入玩法题库」后，其作品不会再出现在题目里。
          失效、私密、下架作品会自动被过滤。答题只记录个人成绩，不做全服排名。
        </p>
      </section>

      <section v-if="me.participated && me.today" class="section-card today-result">
        <div>
          <span class="muted">今天的挑战</span>
          <h3>{{ me.today.score }} / {{ me.today.total }} 分</h3>
          <p>最高连续答对 {{ me.today.maxStreak }} 题</p>
        </div>
        <el-button round @click="showTodayResult">查看今日成绩</el-button>
      </section>

      <section class="section-card history-card">
        <div class="list-heading"><h2>近 30 天挑战记录</h2><span class="muted">仅本人可见</span></div>
        <div v-if="me.history?.length" class="quiz-history">
          <div v-for="item in me.history" :key="item.date" class="history-row">
            <span>{{ item.date }}</span>
            <strong>{{ item.score }} / {{ item.total }}</strong>
            <small>最高连对 {{ item.maxStreak }}</small>
          </div>
        </div>
        <p v-else class="muted">还没有挑战记录，先来一局吧。</p>
      </section>
    </template>

    <section v-else class="section-card quiz-play">
      <div class="progress-row">
        <span>第 {{ index + 1 }} / {{ session.total }} 题</span>
        <el-progress :percentage="Math.round(((index + 1) / session.total) * 100)" :show-text="false" :stroke-width="6" />
      </div>

      <div class="listen-card">
        <button class="listen-button" type="button" :aria-label="'重播第 ' + (index + 1) + ' 题'" @click="playClip">
          <el-icon><VideoPlay /></el-icon>
          重播 15 秒
        </button>
        <div class="listen-bars" aria-hidden="true">
          <i v-for="n in 24" :key="n" :style="{ height: `${18 + ((n * 17) % 34)}px` }" />
        </div>
        <small>片段来自公开作品，不展示标题和作者</small>
      </div>

      <h3 class="question-title">{{ questionTitle }}</h3>
      <div class="option-grid">
        <button
          v-for="option in currentQuestion?.options || []"
          :key="option.userId ?? option.optionId"
          type="button"
          class="option-button"
          :class="optionClass(option)"
          :disabled="Boolean(feedback) || submitting"
          @click="choose(option)"
        >
          <el-avatar v-if="!session.quizType" :size="34" :src="fileUrl(option.avatar)" alt="用户头像" />
          <span class="option-index" v-if="session.quizType">{{ String.fromCharCode(65 + option.optionId) }}</span>
          <span>{{ option.nickname || option.label }}</span>
          <el-icon v-if="isCorrectOption(option)"><CircleCheck /></el-icon>
          <el-icon v-else-if="isSelectedOption(option)"><CircleClose /></el-icon>
        </button>
      </div>

      <p v-if="feedback" class="answer-hint" :class="feedback.correct ? 'right' : 'wrong'">
        {{ feedback.correct ? '答对了，1.5 秒后进入下一题。' : '答错了，正确答案已标绿，1.5 秒后继续。' }}
      </p>
      <p v-else class="muted">选择后立即反馈，不会扣除分数。</p>
      <div class="quiz-play-actions">
        <el-button link @click="exitQuiz">退出本轮</el-button>
        <span>{{ session.mode === 'daily' ? '每日挑战' : session.quizType ? MODE_LABEL[session.quizType] : '自由练习' }}</span>
      </div>
    </section>

    <section v-if="result && !session" class="section-card result-card">
      <span class="mode-badge">{{ result.mode === 'daily' ? '每日挑战' : '自由练习' }}</span>
      <h2>{{ result.score }} / {{ result.total }} 分</h2>
      <p>最高连续答对 {{ result.maxStreak }} 题</p>
      <p v-if="result.mode === 'daily'" class="muted">今天的挑战已完成，明天 0 点刷新。</p>
      <div class="result-actions">
        <el-button round @click="backHome">回到玩法首页</el-button>
        <el-button v-if="result.mode === 'practice' && result.typed" type="primary" round @click="startTyped(result.typed)">再来一组</el-button>
        <el-button v-else-if="result.mode === 'practice'" type="primary" round @click="startPractice">再来一组</el-button>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { CircleCheck, CircleClose, VideoPlay } from '@element-plus/icons-vue';
import { getDailyQuiz, getPracticeQuiz, getQuizMe, submitQuizAnswer, startGuessQuiz, submitTypedAnswer } from '@/api/quiz';
import { useSiteStore } from '@/store/site';
import { usePlayerStore } from '@/store/player';
import { fileUrl } from '@/utils/media';

const player = usePlayerStore();
const site = useSiteStore();
const MODE_LABEL = { guess_name: '猜歌名', guess_category: '猜分类' };
const me = ref({ bestScore: 0, bestStreak: 0, today: null, participated: false, history: [] });
const session = ref(null);
const index = ref(0);
const feedback = ref(null);
const submitting = ref(false);
const result = ref(null);
let clipTimer = null;
let advanceTimer = null;

const currentQuestion = computed(() => session.value?.questions?.[index.value] || null);
const questionTitle = computed(() => currentQuestion.value?.question || '这段旋律的创作者是？');

function clearTimers() {
  clearTimeout(clipTimer);
  clearTimeout(advanceTimer);
  clipTimer = null;
  advanceTimer = null;
}

async function loadMe() {
  me.value = await getQuizMe().catch(() => me.value);
}

async function startDaily() {
  if (me.value.participated) return;
  clearTimers();
  try {
    const data = await getDailyQuiz();
    if (data.participated) {
      result.value = { ...data.result, mode: 'daily' };
      await loadMe();
      return;
    }
    session.value = data;
    index.value = 0;
    feedback.value = null;
    result.value = null;
    playClip();
  } catch (err) {
    ElMessage.warning(err.message || '题库暂时还没有准备好');
  }
}

async function startTyped(type) {
  clearTimers();
  try {
    const data = await startGuessQuiz(type, 5);
    session.value = { ...data, quizType: type };
    index.value = 0;
    feedback.value = null;
    result.value = null;
    playClip();
  } catch (err) {
    ElMessage.warning(err.message || '题库暂时还没有准备好');
  }
}

async function startPractice() {
  clearTimers();
  try {
    const data = await getPracticeQuiz(5);
    session.value = data;
    index.value = 0;
    feedback.value = null;
    result.value = null;
    playClip();
  } catch (err) {
    ElMessage.warning(err.message || '题库暂时还没有准备好');
  }
}

function playClip() {
  const question = currentQuestion.value;
  if (!question) return;
  clearTimeout(clipTimer);
  player.playAll([{
    demoId: -question.questionId,
    title: '听歌识创作者片段',
    audioUrl: question.audioUrl,
    coverUrl: '',
    duration: question.clipSeconds,
    author: { nickname: '隐藏创作者' },
    isAvailable: true,
    reportable: false,
  }]);
  clipTimer = setTimeout(() => player.pause(), question.clipSeconds * 1000);
}

function isCorrectOption(option) {
  return Boolean(feedback.value && (session.value?.quizType ? option.optionId === feedback.value.correctOptionId : option.userId === feedback.value.correctUserId));
}
function isSelectedOption(option) {
  return Boolean(feedback.value && (session.value?.quizType ? option.optionId === feedback.value.selectedOptionId : option.userId === feedback.value.selectedUserId));
}
function optionClass(option) {
  if (!feedback.value) return '';
  if (isCorrectOption(option)) return 'is-correct';
  if (isSelectedOption(option)) return 'is-wrong';
  return 'is-muted';
}

async function choose(option) {
  if (feedback.value || submitting.value || !currentQuestion.value) return;
  submitting.value = true;
  try {
    const data = session.value.quizType
      ? await submitTypedAnswer({ sessionId: session.value.sessionId, questionId: currentQuestion.value.questionId, optionId: option.optionId })
      : await submitQuizAnswer({ sessionId: session.value.sessionId, questionId: currentQuestion.value.questionId, optionUserId: option.userId });
    feedback.value = data;
    player.pause();
    if (data.finished) {
      result.value = { score: data.score, total: data.total, maxStreak: data.maxStreak, mode: session.value.mode, typed: session.value.quizType || null };
    }
    advanceTimer = setTimeout(async () => {
      if (data.finished) {
        session.value = null;
        feedback.value = null;
        await loadMe();
        return;
      }
      index.value += 1;
      feedback.value = null;
      playClip();
    }, 1500);
  } catch (err) {
    ElMessage.warning(err.message || '提交答案失败，请重试');
  } finally {
    submitting.value = false;
  }
}

function showTodayResult() {
  if (me.value.today) result.value = { ...me.value.today, mode: 'daily' };
}

function exitQuiz() {
  clearTimers();
  player.pause();
  session.value = null;
  feedback.value = null;
}

function backHome() {
  result.value = null;
  session.value = null;
  feedback.value = null;
  loadMe();
}

onMounted(loadMe);
onUnmounted(() => {
  clearTimers();
  player.pause();
});
</script>

<style scoped>
.quiz-nav { opacity: 0.78; }
.option-index { width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; background: rgba(108, 92, 231, 0.12); color: #6c5ce7; font-size: 11px; flex-shrink: 0; }

.quiz-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
  margin-bottom: 20px;
}

.quiz-stats div {
  padding: 16px;
  border-radius: 14px;
  background: var(--yy-bg-soft);
}

.quiz-stats strong {
  display: block;
  font-size: 26px;
  color: var(--yy-ink);
}

.quiz-stats span {
  display: block;
  margin-top: 4px;
  color: var(--yy-ink-3);
  font-size: 12px;
}

.mode-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.mode-card {
  padding: 20px;
  border-radius: 16px;
  border: 1px solid var(--yy-line);
  background: var(--yy-bg-soft);
}

.mode-card.daily { border-color: rgba(108, 92, 231, 0.36); }
.mode-badge { display: inline-block; padding: 3px 9px; border-radius: 999px; background: rgba(108, 92, 231, 0.12); color: #6c5ce7; font-size: 11px; }
.mode-card h3 { margin: 12px 0 6px; }
.mode-card p { color: var(--yy-ink-3); font-size: 13px; line-height: 1.7; min-height: 44px; }
.quiz-rules { margin-top: 18px; color: var(--yy-ink-3); font-size: 12px; line-height: 1.8; }

.today-result { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-top: 16px; }
.today-result h3 { margin: 6px 0; font-size: 24px; }
.today-result p { color: var(--yy-ink-3); font-size: 12px; }

.history-card { margin-top: 16px; }
.quiz-history { display: grid; gap: 6px; }
.history-row { display: grid; grid-template-columns: 1fr 100px 120px; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--yy-line); font-size: 13px; }
.history-row small { color: var(--yy-ink-3); text-align: right; }

.progress-row { display: flex; align-items: center; gap: 12px; color: var(--yy-ink-3); font-size: 12px; }
.progress-row .el-progress { flex: 1; }
.listen-card { margin: 20px 0; padding: 22px; border-radius: 16px; background: linear-gradient(135deg, rgba(108, 92, 231, 0.13), rgba(108, 92, 231, 0.03)); text-align: center; }
.listen-button { border: 0; border-radius: 999px; padding: 10px 18px; min-height: 44px; cursor: pointer; color: #fff; background: #6c5ce7; display: inline-flex; align-items: center; gap: 6px; }
.listen-button:hover { background: #5b4bd1; }
.listen-bars { display: flex; align-items: center; justify-content: center; gap: 4px; height: 54px; margin: 16px 0 8px; }
.listen-bars i { width: 3px; border-radius: 3px; background: #8d80ee; opacity: .7; animation: quiz-pulse 1.1s ease-in-out infinite alternate; }
.listen-bars i:nth-child(3n) { animation-delay: .2s; }
.listen-bars i:nth-child(4n) { animation-delay: .4s; }
@keyframes quiz-pulse { from { transform: scaleY(.55); opacity: .4; } to { transform: scaleY(1); opacity: .9; } }
.listen-card small { color: var(--yy-ink-3); font-size: 11px; }
.question-title { margin: 8px 0 14px; font-size: 18px; }
.option-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.option-button { min-height: 54px; display: flex; align-items: center; gap: 10px; padding: 10px 14px; border: 1px solid var(--yy-line); border-radius: 12px; background: var(--yy-bg-soft); color: var(--yy-ink); cursor: pointer; text-align: left; font-size: 14px; }
.option-button:hover:not(:disabled) { border-color: #8d80ee; }
.option-button.is-correct { border-color: #4fb36b; background: rgba(79, 179, 107, 0.13); }
.option-button.is-wrong { border-color: #e05a6a; background: rgba(224, 90, 106, 0.13); }
.option-button.is-muted { opacity: .55; }
.answer-hint { margin: 14px 0 0; font-size: 13px; }
.answer-hint.right { color: #3f9c2b; }
.answer-hint.wrong { color: #d34c5d; }
.quiz-play-actions { display: flex; justify-content: space-between; align-items: center; margin-top: 18px; color: var(--yy-ink-3); font-size: 12px; }
.result-card { text-align: center; margin-top: 16px; }
.result-card h2 { margin: 14px 0 6px; font-size: 36px; }
.result-card p { color: var(--yy-ink-3); }
.result-actions { display: flex; justify-content: center; gap: 10px; margin-top: 16px; }

@media (max-width: 680px) {
  .quiz-stats { grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .quiz-stats div { padding: 12px 8px; }
  .quiz-stats strong { font-size: 21px; }
  .mode-grid, .option-grid { grid-template-columns: 1fr; }
  .today-result { align-items: flex-start; flex-direction: column; }
  .history-row { grid-template-columns: 1fr 80px; }
  .history-row small { display: none; }
}
</style>
