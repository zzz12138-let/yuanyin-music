<template>
  <div>
    <div class="page-heading"><div><h2>主题挑战管理</h2><p>人工创建主题、结束后精选；不设投票和流量加权。</p></div></div>
    <div class="section-card">
      <h3>创建活动</h3>
      <el-form label-position="top">
        <el-form-item label="标题"><el-input v-model="form.title" maxlength="100" /></el-form-item>
        <el-form-item label="说明"><el-input v-model="form.intro" type="textarea" :rows="3" maxlength="1000" show-word-limit /></el-form-item>
        <el-form-item label="关联标签"><el-input v-model="form.tag" maxlength="10" placeholder="例如：民谣" /></el-form-item>
        <el-form-item label="起止时间">
          <el-date-picker v-model="range" type="datetimerange" range-separator="至" start-placeholder="开始" end-placeholder="结束" />
        </el-form-item>
        <el-button type="primary" :loading="saving" @click="create">创建活动</el-button>
      </el-form>
    </div>
    <div class="section-card">
      <h3>活动列表</h3>
      <div v-if="!list.length" class="form-hint">还没有活动。</div>
      <div v-for="item in list" :key="item.id" class="admin-row">
        <div><strong>{{ item.title }}</strong><small>#{{ item.tag }} · {{ STATUS[item.status] }} · {{ item.entryCount }} 投稿</small></div>
        <div>
          <el-button size="small" @click="$router.push(`/challenges/${item.id}`)">查看</el-button>
          <el-button size="small" type="primary" plain @click="openQuiz(item)">答题配置</el-button>
          <el-button v-if="item.status === 1" size="small" type="warning" @click="end(item)">结束</el-button>
        </div>
      </div>
    </div>

    <el-dialog v-model="quizVisible" :title="`答题配置 · ${quizChallenge?.title || ''}`" width="720px">
      <div class="quiz-toolbar">
        <span class="form-hint">题目只从本期公开投稿抽取，最多 10 道；用户成绩仅自己可见。</span>
        <el-button type="primary" size="small" :loading="generating" :disabled="![1].includes(quizChallenge?.status)" @click="generateQuiz">从投稿生成题目</el-button>
      </div>
      <div v-if="quizLoading" class="form-hint">正在加载…</div>
      <div v-else-if="!quizQuestions.length" class="form-hint">还没有题目。活动进行中时可从当期投稿批量生成。</div>
      <div v-else class="quiz-admin-list">
        <article v-for="q in quizQuestions" :key="q.quizId" class="quiz-admin-row">
          <div>
            <strong>{{ q.question }}</strong>
            <p>{{ q.options.map((o, i) => `${String.fromCharCode(65 + i)}. ${o}`).join('　') }}</p>
            <small>正确答案：{{ String.fromCharCode(65 + Number(q.correctIndex)) }}</small>
          </div>
          <el-button type="danger" text size="small" @click="removeQuiz(q)">删除</el-button>
        </article>
      </div>
      <template #footer><el-button @click="quizVisible = false">关闭</el-button></template>
    </el-dialog>
  </div>
</template>
<script setup>
import { onMounted, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { createChallenge, listChallenges, updateChallenge } from '@/api/v025';
import { getAdminChallengeQuiz, generateChallengeQuiz, deleteChallengeQuiz } from '@/api/v027';
const STATUS = { 0: '未开始', 1: '进行中', 2: '已结束', 3: '已归档' };
const list = ref([]); const range = ref([]); const saving = ref(false);
const form = reactive({ title: '', intro: '', tag: '' });
const quizVisible = ref(false); const quizChallenge = ref(null); const quizQuestions = ref([]); const quizStats = ref(null); const quizLoading = ref(false); const generating = ref(false);
async function load() { const data = await listChallenges(); list.value = data.list; }
async function create() {
  if (!form.title || !form.intro || !form.tag || !range.value?.length) { ElMessage.warning('把标题、说明、标签和时间都填上'); return; }
  saving.value = true;
  try { await createChallenge({ ...form, startAt: range.value[0].toISOString(), endAt: range.value[1].toISOString() }); ElMessage.success('活动已创建'); form.title = ''; form.intro = ''; form.tag = ''; range.value = []; await load(); } catch { /* message */ } finally { saving.value = false; }
}
async function end(item) { await updateChallenge(item.id, { status: 2 }); ElMessage.success('活动已结束'); await load(); }
async function openQuiz(item) {
  quizChallenge.value = item; quizVisible.value = true; quizLoading.value = true; quizQuestions.value = [];
  try { const data = await getAdminChallengeQuiz(item.id); quizQuestions.value = data.list || []; quizStats.value = data.stats || null; } catch { /* message */ } finally { quizLoading.value = false; }
}
async function generateQuiz() {
  if (!quizChallenge.value) return;
  generating.value = true;
  try { const data = await generateChallengeQuiz(quizChallenge.value.id); ElMessage.success(`已生成 ${data.created} 道题`); await openQuiz(quizChallenge.value); } catch { /* message */ } finally { generating.value = false; }
}
async function removeQuiz(q) {
  await deleteChallengeQuiz(quizChallenge.value.id, q.quizId);
  ElMessage.success('题目已删除');
  await openQuiz(quizChallenge.value);
}
onMounted(load);
</script>
<style scoped>
.admin-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 0; border-bottom: 1px solid #eef0f6; }
.admin-row strong, .admin-row small { display: block; } .admin-row small { margin-top: 5px; color: #8b91a2; }
.quiz-toolbar { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 12px; }
.quiz-admin-row { display: flex; justify-content: space-between; gap: 12px; padding: 12px 0; border-bottom: 1px solid var(--yy-line); }
.quiz-admin-row strong { display: block; font-size: 13px; } .quiz-admin-row p { margin: 6px 0 4px; color: var(--yy-ink-3); font-size: 12px; line-height: 1.6; } .quiz-admin-row small { color: #188a6a; font-size: 11px; }
</style>
