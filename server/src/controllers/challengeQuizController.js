/** v0.27 主题挑战专属答题：管理员批量配置，用户个人成绩，不排名。 */
const db = require('../config/db');
const challengeModel = require('../models/challengeModel');
const challengeQuizModel = require('../models/challengeQuizModel');
const { ok, badRequest, notFound, forbidden } = require('../utils/http');
const { parseId, requireString, assert } = require('../utils/validate');
const { sanitizeText } = require('../utils/sanitize');
const { signMediaUrl } = require('../utils/mediaSign');
const { CHALLENGE_QUIZ_MAX } = require('../utils/constants');
const sensitiveService = require('../services/sensitiveService');
const metrics = require('../services/metricsService');

const CLIP_SECONDS = 15;
const QUIZ_QUESTION = '这段 15 秒片段来自本期哪份投稿作品？';

function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

async function assertChallenge(id) {
  const challenge = await challengeModel.find(id);
  if (!challenge) throw notFound('活动不存在');
  return challenge;
}

function mapQuestion(row) {
  return {
    quizId: Number(row.id),
    question: row.question,
    options: row.options,
    audioUrl: signMediaUrl(row.audio_url),
    clipSeconds: CLIP_SECONDS,
  };
}

async function list(req, res) {
  const id = parseId(req.params.id, '活动ID');
  const challenge = await assertChallenge(id);
  if (Number(challenge.status) === 3) throw badRequest('活动已归档');
  const rows = await challengeQuizModel.listByChallenge(id);
  return ok(res, {
    challengeId: id,
    status: Number(challenge.status),
    list: rows.map(mapQuestion),
    personal: await challengeQuizModel.personalBest(id, req.user.user_id),
  });
}

async function answer(req, res) {
  const id = parseId(req.params.id, '活动ID');
  const quizId = parseId(req.body.quizId, '题目ID');
  const selectedIndex = Number(req.body.selectedIndex ?? req.body.selected_index);
  assert(Number.isInteger(selectedIndex) && selectedIndex >= 0 && selectedIndex <= 3, '请选择一个答案');
  const challenge = await assertChallenge(id);
  if (Number(challenge.status) === 3) throw badRequest('活动已归档');
  const quiz = await challengeQuizModel.findById(quizId);
  if (!quiz || Number(quiz.challenge_id) !== id) throw notFound('题目不存在');
  const correct = selectedIndex === Number(quiz.correct_index);
  await challengeQuizModel.recordAttempt({
    quizId, challengeId: id, userId: req.user.user_id, selectedIndex, correct,
  });
  await metrics.record(correct ? 'challenge_quiz_correct' : 'challenge_quiz_wrong');
  return ok(res, {
    correct,
    correctIndex: Number(quiz.correct_index),
    personal: await challengeQuizModel.personalBest(id, req.user.user_id),
    note: '成绩仅你自己可见，不设排名与奖励。',
  }, correct ? '答对啦' : '再听一遍试试');
}

async function me(req, res) {
  const id = parseId(req.params.id, '活动ID');
  return ok(res, await challengeQuizModel.personalBest(id, req.user.user_id));
}

async function adminList(req, res) {
  const id = parseId(req.params.id, '活动ID');
  await assertChallenge(id);
  const rows = await challengeQuizModel.listByChallenge(id);
  return ok(res, {
    list: rows.map((row) => ({ ...mapQuestion(row), correctIndex: Number(row.correct_index), sourceDemoId: row.source_demo_id })),
    stats: await challengeQuizModel.stats(id),
  });
}

async function generate(req, res) {
  const id = parseId(req.params.id, '活动ID');
  const challenge = await assertChallenge(id);
  if (Number(challenge.status) === 2 || Number(challenge.status) === 3) throw badRequest('活动已结束，不能再新增题目');
  const entries = await challengeModel.entries(id, { pageSize: 200, offset: 0, publicOnly: true });
  if (entries.length < 4) throw badRequest('至少需要 4 份公开投稿，才能生成四选一题目');
  const existing = await challengeQuizModel.countByChallenge(id);
  const remain = CHALLENGE_QUIZ_MAX - existing;
  if (remain <= 0) throw badRequest(`每场活动最多 ${CHALLENGE_QUIZ_MAX} 道题`);
  const wanted = Math.min(remain, Number(req.body.count) || remain, entries.length);

  const created = [];
  for (const entry of shuffle(entries).slice(0, wanted)) {
    const correctTitle = String(entry.title || '').slice(0, 80);
    const distractors = shuffle(entries.filter((item) => item.demo_id !== entry.demo_id).map((item) => String(item.title || '').slice(0, 80)))
      .filter((title) => title && title !== correctTitle);
    if (distractors.length < 3) continue;
    const options = shuffle([correctTitle, ...distractors.slice(0, 3)]);
    const correctIndex = options.indexOf(correctTitle);
    await sensitiveService.assertSafe(`${QUIZ_QUESTION} ${options.join(' ')}`, { scene: 'challenge_quiz', userId: req.user.user_id, ip: req.ip });
    const row = await challengeQuizModel.create({
      challengeId: id,
      sourceDemoId: entry.demo_id,
      audioUrl: entry.current_audio_url || entry.audio_url,
      question: QUIZ_QUESTION,
      options,
      correctIndex,
    });
    created.push(row);
  }
  if (!created.length) throw badRequest('没有可用作品生成题目');
  await metrics.record('challenge_quiz_generate');
  return ok(res, { created: created.length, list: created.map(mapQuestion) }, `已生成 ${created.length} 道活动题目`);
}

async function remove(req, res) {
  const id = parseId(req.params.id, '活动ID');
  const quizId = parseId(req.params.quizId, '题目ID');
  const quiz = await challengeQuizModel.findById(quizId);
  if (!quiz || Number(quiz.challenge_id) !== id) throw notFound('题目不存在');
  await challengeQuizModel.remove(quizId);
  return ok(res, { quizId }, '题目已删除');
}

async function adminStats(req, res) {
  const id = parseId(req.params.id, '活动ID');
  return ok(res, await challengeQuizModel.stats(id));
}

module.exports = { list, answer, me, adminList, generate, remove, adminStats, CLIP_SECONDS };
