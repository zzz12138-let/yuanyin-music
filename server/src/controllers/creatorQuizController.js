/** v0.27 创作者自定义答题：题目、答题、正确率（不公开答题用户）。 */
const { ok, badRequest, forbidden, notFound } = require('../utils/http');
const { parseId, requireString, assert } = require('../utils/validate');
const { sanitizeText } = require('../utils/sanitize');
const { signMediaUrl } = require('../utils/mediaSign');
const { CREATOR_QUIZ_MAX, CREATOR_QUIZ_QUESTION_MAX, CREATOR_QUIZ_OPTION_MAX } = require('../utils/constants');
const sensitiveService = require('../services/sensitiveService');
const social = require('../services/socialService');
const metrics = require('../services/metricsService');
const db = require('../config/db');
const demoModel = require('../models/demoModel');
const creatorQuizModel = require('../models/creatorQuizModel');

const CLIP_SECONDS = 15;

function parseOptions(input) {
  assert(Array.isArray(input) && input.length === 4, '请设置 4 个选项');
  const options = input.map((item, index) => {
    const value = requireString(sanitizeText(item), `第 ${index + 1} 个选项`, { max: CREATOR_QUIZ_OPTION_MAX });
    return value;
  });
  assert(new Set(options).size === 4, '4 个选项不能重复');
  return options;
}

function parseQuestion(body) {
  const question = requireString(sanitizeText(body.question), '题目', { max: CREATOR_QUIZ_QUESTION_MAX });
  const options = parseOptions(body.options);
  const correctIndex = Number(body.correctIndex ?? body.correct_index);
  assert(Number.isInteger(correctIndex) && correctIndex >= 0 && correctIndex <= 3, '正确答案不正确');
  return { question, options, correctIndex };
}

function mapQuestion(row, viewerId, includeAnswer = false) {
  const question = {
    quizId: Number(row.id),
    question: row.question,
    options: row.options,
    audioUrl: signMediaUrl(row.current_audio_url || row.audio_url),
    clipSeconds: CLIP_SECONDS,
    createdAt: row.created_at,
  };
  if (includeAnswer) question.correctIndex = Number(row.correct_index);
  question.canManage = Number(row.creator_id) === Number(viewerId);
  return question;
}

async function assertOwner(demoId, userId) {
  const demo = await demoModel.findOwned(demoId, userId);
  if (!demo) throw notFound('作品不存在或无权管理');
  return demo;
}

async function list(req, res) {
  const demoId = parseId(req.params.id, '作品ID');
  const demo = await demoModel.findDetail(demoId, req.user.user_id);
  if (!demo) throw notFound('作品不存在');
  if (Number(demo.is_deleted) !== 0 || (Number(demo.is_public) !== 1 && Number(demo.user_id) !== Number(req.user.user_id))) {
    throw notFound('作品不存在或不可见');
  }
  const rows = await creatorQuizModel.listByDemo(demoId);
  const isOwner = Number(demo.user_id) === Number(req.user.user_id);
  return ok(res, {
    demoTitle: demo.title,
    isOwner,
    list: rows.map((row) => mapQuestion(row, req.user.user_id, isOwner)),
  });
}

async function create(req, res) {
  const demoId = parseId(req.params.id, '作品ID');
  const demo = await demoModel.findDetail(demoId, req.user.user_id);
  if (!demo || Number(demo.user_id) !== Number(req.user.user_id)) throw notFound('作品不存在或无权管理');
  if (Number(demo.is_public) !== 1) throw badRequest('请先把作品设为公开，再出题');
  if ((await creatorQuizModel.countByDemo(demoId)) >= CREATOR_QUIZ_MAX) {
    throw badRequest(`每首作品最多出 ${CREATOR_QUIZ_MAX} 道题`);
  }
  const data = parseQuestion(req.body);
  await sensitiveService.assertSafe(`${data.question} ${data.options.join(' ')}`, { scene: 'creator_quiz', userId: req.user.user_id, ip: req.ip });
  const quiz = await creatorQuizModel.create({ demoId, creatorId: req.user.user_id, ...data });
  await metrics.record('creator_quiz_create');
  return ok(res, mapQuestion({ ...quiz, audio_url: demo.audio_url, current_audio_url: demo.current_audio_url }, req.user.user_id), '题目已添加');
}

async function update(req, res) {
  const quizId = parseId(req.params.quizId, '题目ID');
  const quiz = await creatorQuizModel.findOwnedQuiz(quizId, req.user.user_id);
  if (!quiz) throw notFound('题目不存在或无权编辑');
  const data = parseQuestion(req.body);
  await sensitiveService.assertSafe(`${data.question} ${data.options.join(' ')}`, { scene: 'creator_quiz', userId: req.user.user_id, ip: req.ip });
  const updated = await creatorQuizModel.update(quizId, data);
  return ok(res, { quizId: Number(updated.id), question: updated.question, options: updated.options, correctIndex: updated.correct_index }, '题目已更新');
}

async function remove(req, res) {
  const quizId = parseId(req.params.quizId, '题目ID');
  const quiz = await creatorQuizModel.findOwnedQuiz(quizId, req.user.user_id);
  if (!quiz) throw notFound('题目不存在或无权删除');
  await creatorQuizModel.remove(quizId);
  return ok(res, { quizId }, '题目已删除');
}

async function answer(req, res) {
  const quizId = parseId(req.params.quizId, '题目ID');
  const selectedIndex = Number(req.body.selectedIndex ?? req.body.selected_index);
  assert(Number.isInteger(selectedIndex) && selectedIndex >= 0 && selectedIndex <= 3, '请选择一个答案');
  const quiz = await creatorQuizModel.findById(quizId);
  if (!quiz) throw notFound('题目不存在');
  const demo = await demoModel.findDetail(quiz.demo_id, req.user.user_id);
  if (!demo || Number(demo.is_deleted) !== 0) throw notFound('作品不存在或已失效');
  if (Number(demo.is_public) !== 1 && Number(demo.user_id) !== Number(req.user.user_id)) throw notFound('作品不存在或已失效');

  const correct = selectedIndex === Number(quiz.correct_index);
  await creatorQuizModel.recordAttempt({
    quizId, demoId: quiz.demo_id, userId: req.user.user_id, selectedIndex, correct,
  });
  await metrics.record(correct ? 'creator_quiz_correct' : 'creator_quiz_wrong');
  if (correct && Number(quiz.creator_id) !== Number(req.user.user_id)) {
    const rows = await db.query('SELECT quiz_notify FROM `user` WHERE user_id = ? LIMIT 1', [quiz.creator_id]);
    if (rows[0] && Number(rows[0].quiz_notify) !== 0) {
      await social.notify(quiz.creator_id, {
        type: 'quiz',
        title: '有人答对了你的作品题目',
        content: `《${demo.title}》的答题挑战收到一次正确答案`,
        link: `/demo/${quiz.demo_id}`,
      });
    }
  }
  return ok(res, { correct, correctIndex: Number(quiz.correct_index), explanation: '答对答错只在本次页面反馈，不公开成绩。' }, correct ? '答对啦' : '再听一遍试试');
}

async function stats(req, res) {
  const demoId = parseId(req.params.id, '作品ID');
  await assertOwner(demoId, req.user.user_id);
  return ok(res, await creatorQuizModel.stats(demoId));
}

module.exports = { list, create, update, remove, answer, stats, CLIP_SECONDS };
