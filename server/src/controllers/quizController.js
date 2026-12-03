/**
 * 听歌识创作者接口。只返回答题所需的音频片段与四个创作者选项，
 * 不返回作品标题、作者署名或正确答案，避免提前泄题。
 */
const quizModel = require('../models/quizModel');
const userModel = require('../models/userModel');
const { ok, badRequest } = require('../utils/http');
const { parseId, assert } = require('../utils/validate');
const { signMediaUrl } = require('../utils/mediaSign');
const features = require('../utils/features');

const CLIP_SECONDS = 15;

function mapQuestion(question) {
  return {
    questionId: question.id,
    audioUrl: signMediaUrl(question.audioUrl),
    clipSeconds: CLIP_SECONDS,
    options: question.options.map((option) => ({
      userId: option.userId,
      nickname: option.nickname,
      avatar: signMediaUrl(option.avatar),
    })),
  };
}

function mapResult(session) {
  return {
    sessionId: session.session_id,
    score: Number(session.score),
    total: Number(session.total),
    maxStreak: Number(session.max_streak),
    submitted: Number(session.submitted) === 1,
  };
}

async function daily(req, res) {
  const session = await quizModel.getDaily(req.user.user_id);
  if (Number(session.submitted) === 1) {
    return ok(res, { participated: true, result: mapResult(session) });
  }
  return ok(res, {
    participated: false,
    sessionId: session.session_id,
    total: Number(session.total),
    clipSeconds: CLIP_SECONDS,
    questions: session.questions.map(mapQuestion),
  });
}

async function practice(req, res) {
  const count = Number(req.query.count) || quizModel.DAILY_COUNT;
  const session = await quizModel.createPractice(req.user.user_id, count);
  return ok(res, {
    sessionId: session.session_id,
    total: Number(session.total),
    clipSeconds: CLIP_SECONDS,
    questions: session.questions.map(mapQuestion),
  });
}

async function answer(req, res) {
  const sessionId = parseId(req.body.sessionId, '答题会话');
  const questionId = parseId(req.body.questionId, '题目');
  const optionUserId = parseId(req.body.optionUserId, '选项');
  return ok(res, await quizModel.answer(sessionId, req.user.user_id, questionId, optionUserId));
}

async function me(req, res) {
  return ok(res, await quizModel.getMe(req.user.user_id));
}

async function setting(req, res) {
  assert(typeof req.body.allowQuiz === 'boolean' || [0, 1].includes(Number(req.body.allowQuiz)), '题库开关不正确');
  const allowQuiz = req.body.allowQuiz === true || Number(req.body.allowQuiz) === 1;
  await userModel.setAllowQuiz(req.user.user_id, allowQuiz);
  return ok(res, { allowQuiz }, allowQuiz ? '已允许作品进入玩法题库' : '已关闭作品进入玩法题库');
}


function mapTypedQuestion(question) {
  return {
    questionId: question.id,
    question: question.question,
    audioUrl: signMediaUrl(question.audioUrl),
    clipSeconds: CLIP_SECONDS,
    options: question.options.map((option) => ({ optionId: option.optionId, label: option.label })),
  };
}

async function modes(req, res) {
  return ok(res, { list: await quizModel.typedModes() });
}

async function guess(req, res) {
  const type = String(req.query.type || '');
  if (!['guess_name', 'guess_category'].includes(type)) throw badRequest('答题类型不正确');
  if (!features.isEnabled(type === 'guess_name' ? 'GUESS_NAME' : 'GUESS_CATEGORY')) {
    throw require('../utils/http').serviceUnavailable('该答题模式暂时关闭');
  }
  const count = Number(req.query.count) || quizModel.DAILY_COUNT;
  const session = await quizModel.createTypedSession(req.user.user_id, type, count);
  return ok(res, {
    sessionId: session.session_id,
    quizType: session.quiz_type,
    total: Number(session.total),
    clipSeconds: CLIP_SECONDS,
    questions: session.questions.map(mapTypedQuestion),
  });
}

async function typedAnswer(req, res) {
  const sessionId = parseId(req.body.sessionId, '答题会话');
  const questionId = parseId(req.body.questionId, '题目');
  const optionId = Number(req.body.optionId);
  assert(Number.isInteger(optionId) && optionId >= 0, '选项不合法');
  return ok(res, await quizModel.answerTyped(sessionId, req.user.user_id, questionId, optionId));
}

module.exports = { daily, practice, answer, me, setting, modes, guess, typedAnswer, CLIP_SECONDS };
