/**
 * 听歌识创作者：题库随机、每日一次、自由练习、个人成绩。
 * 题库实时从公开作品查询，不维护独立题表；创作者关闭 allow_quiz 后立即停止出题。
 */
const db = require('../config/db');
const { serviceUnavailable, notFound } = require('../utils/http');

const DAILY_COUNT = 5;
const PRACTICE_MAX = 20;
const QUIZ_MIN_DURATION = 30;
const OPTION_COUNT = 4;

function todayKey() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function parseJson(value, fallback) {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'object') return value;
  try { return JSON.parse(value); } catch { return fallback; }
}

function dateOnly(value) {
  if (!value) return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function eligibleDemos(limit) {
  return db.query(
    `SELECT d.demo_id, d.user_id,
            COALESCE((SELECT dv.audio_url FROM demo_versions dv WHERE dv.demo_id = d.demo_id AND dv.version_no = d.current_version AND dv.is_deleted = 0 LIMIT 1), d.audio_url) AS audio_url,
            COALESCE((SELECT dv.duration_sec FROM demo_versions dv WHERE dv.demo_id = d.demo_id AND dv.version_no = d.current_version AND dv.is_deleted = 0 LIMIT 1), d.duration) AS duration,
            d.title, d.category,
            u.nickname, u.avatar
     FROM music_demo d
     JOIN \`user\` u ON u.user_id = d.user_id
     WHERE d.is_deleted = 0 AND d.is_public = 1 AND d.is_blocked = 0
       AND COALESCE((SELECT dv.duration_sec FROM demo_versions dv WHERE dv.demo_id = d.demo_id AND dv.version_no = d.current_version AND dv.is_deleted = 0 LIMIT 1), d.duration) >= ?
       AND u.allow_quiz = 1 AND u.status <> 2
     ORDER BY RAND() LIMIT ?`,
    [QUIZ_MIN_DURATION, limit]
  );
}

async function eligibleCreators() {
  return db.query(
    `SELECT DISTINCT u.user_id, u.nickname, u.avatar
     FROM music_demo d JOIN \`user\` u ON u.user_id = d.user_id
     WHERE d.is_deleted = 0 AND d.is_public = 1 AND d.is_blocked = 0
       AND COALESCE((SELECT dv.duration_sec FROM demo_versions dv WHERE dv.demo_id = d.demo_id AND dv.version_no = d.current_version AND dv.is_deleted = 0 LIMIT 1), d.duration) >= ?
       AND u.allow_quiz = 1 AND u.status <> 2`,
    [QUIZ_MIN_DURATION]
  );
}

async function eligibleCount() {
  const rows = await db.query(
    `SELECT COUNT(*) AS total,
            COUNT(DISTINCT d.user_id) AS creators
     FROM music_demo d JOIN \`user\` u ON u.user_id = d.user_id
     WHERE d.is_deleted = 0 AND d.is_public = 1 AND d.is_blocked = 0
       AND COALESCE((SELECT dv.duration_sec FROM demo_versions dv WHERE dv.demo_id = d.demo_id AND dv.version_no = d.current_version AND dv.is_deleted = 0 LIMIT 1), d.duration) >= ?
       AND u.allow_quiz = 1 AND u.status <> 2`,
    [QUIZ_MIN_DURATION]
  );
  return { demos: Number(rows[0]?.total || 0), creators: Number(rows[0]?.creators || 0) };
}

async function buildQuestions(count) {
  const demos = await eligibleDemos(count);
  if (demos.length < count) {
    throw serviceUnavailable('题库暂未准备完成，等创作者们上传更多作品后再来吧');
  }
  const creators = await eligibleCreators();
  if (creators.length < OPTION_COUNT) {
    throw serviceUnavailable('题库创作者还不够多，等更多音乐人加入后再来吧');
  }
  return demos.map((demo) => {
    const correct = creators.find((item) => Number(item.user_id) === Number(demo.user_id));
    const others = shuffle(creators.filter((item) => Number(item.user_id) !== Number(demo.user_id))).slice(0, OPTION_COUNT - 1);
    const options = shuffle([correct, ...others]).filter(Boolean).map((item) => ({
      userId: Number(item.user_id),
      nickname: item.nickname,
      avatar: item.avatar,
    }));
    return {
      id: Number(demo.demo_id),
      demoId: Number(demo.demo_id),
      audioUrl: demo.audio_url,
      correctUserId: Number(demo.user_id),
      options,
    };
  });
}

function normalizeSession(row) {
  if (!row) return null;
  return {
    ...row,
    questions: parseJson(row.questions, []),
    answers: parseJson(row.answers, []),
  };
}

async function findSession(sessionId, userId) {
  const rows = await db.query('SELECT * FROM quiz_session WHERE session_id = ? AND user_id = ? LIMIT 1', [sessionId, userId]);
  return normalizeSession(rows[0]);
}

async function findDaily(userId, date = todayKey()) {
  const rows = await db.query(
    "SELECT * FROM quiz_session WHERE user_id = ? AND mode = 'daily' AND quiz_date = ? LIMIT 1",
    [userId, date]
  );
  return normalizeSession(rows[0]);
}

async function createSession(userId, mode, count) {
  const questions = await buildQuestions(count);
  const date = mode === 'daily' ? todayKey() : null;
  try {
    const result = await db.execute(
      `INSERT INTO quiz_session (user_id, mode, quiz_date, questions, total)
       VALUES (?, ?, ?, ?, ?)`,
      [userId, mode, date, JSON.stringify(questions), count]
    );
    return findSession(result.insertId, userId);
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY' && mode === 'daily') return findDaily(userId, date);
    throw err;
  }
}

async function getDaily(userId) {
  let session = await findDaily(userId);
  if (!session) session = await createSession(userId, 'daily', DAILY_COUNT);
  return session;
}

async function createPractice(userId, count = DAILY_COUNT) {
  const size = Math.max(1, Math.min(PRACTICE_MAX, Number(count) || DAILY_COUNT));
  return createSession(userId, 'practice', size);
}

function summary(session) {
  return {
    sessionId: session.session_id,
    mode: session.mode,
    date: session.quiz_date || null,
    score: Number(session.score),
    total: Number(session.total),
    maxStreak: Number(session.max_streak),
    submitted: Number(session.submitted) === 1,
  };
}

async function answer(sessionId, userId, questionId, optionUserId) {
  const session = await findSession(sessionId, userId);
  if (!session) throw notFound('答题会话不存在');
  if (Number(session.submitted) === 1) {
    return { ...summary(session), finished: true, alreadySubmitted: true };
  }
  const question = session.questions.find((item) => Number(item.id) === Number(questionId));
  if (!question) throw notFound('题目不存在');
  const selected = question.options.find((item) => Number(item.userId) === Number(optionUserId));
  if (!selected) throw notFound('选项不存在');

  const answers = Array.isArray(session.answers) ? [...session.answers] : [];
  const existing = answers.find((item) => Number(item.questionId) === Number(questionId));
  if (existing) {
    return {
      correct: Boolean(existing.correct),
      correctUserId: question.correctUserId,
      selectedUserId: optionUserId,
      score: Number(session.score),
      total: Number(session.total),
      maxStreak: Number(session.max_streak),
      answered: answers.length,
      finished: Number(session.submitted) === 1,
      alreadyAnswered: true,
    };
  }

  const correct = Number(optionUserId) === Number(question.correctUserId);
  answers.push({
    questionId: Number(question.id),
    selectedUserId: Number(optionUserId),
    correct,
    answeredAt: new Date().toISOString(),
  });
  let streak = 0;
  let maxStreak = 0;
  for (const item of answers) {
    streak = item.correct ? streak + 1 : 0;
    maxStreak = Math.max(maxStreak, streak);
  }
  const score = answers.filter((item) => item.correct).length;
  const finished = answers.length >= Number(session.total);
  await db.execute(
    `UPDATE quiz_session SET answers = ?, score = ?, max_streak = ?, submitted = ?, updated_at = NOW() WHERE session_id = ?`,
    [JSON.stringify(answers), score, maxStreak, finished ? 1 : 0, sessionId]
  );
  return {
    correct,
    correctUserId: question.correctUserId,
    selectedUserId: Number(optionUserId),
    score,
    total: Number(session.total),
    maxStreak,
    answered: answers.length,
    finished,
  };
}

async function getMe(userId) {
  const today = todayKey();
  const [bestRows, todayRows, historyRows] = await Promise.all([
    db.query(
      `SELECT COALESCE(MAX(score), 0) AS best_score, COALESCE(MAX(max_streak), 0) AS best_streak
       FROM quiz_session WHERE user_id = ? AND mode = 'daily' AND submitted = 1`,
      [userId]
    ),
    db.query(
      `SELECT * FROM quiz_session WHERE user_id = ? AND mode = 'daily' AND quiz_date = ? LIMIT 1`,
      [userId, today]
    ),
    db.query(
      `SELECT quiz_date, score, total, max_streak FROM quiz_session
       WHERE user_id = ? AND mode = 'daily' AND submitted = 1 AND quiz_date >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
       ORDER BY quiz_date DESC`,
      [userId]
    ),
  ]);
  const todaySession = normalizeSession(todayRows[0]);
  return {
    bestScore: Number(bestRows[0]?.best_score || 0),
    bestStreak: Number(bestRows[0]?.best_streak || 0),
    today: todaySession ? summary(todaySession) : null,
    participated: Boolean(todaySession && Number(todaySession.submitted) === 1),
    history: historyRows.map((row) => ({
      date: dateOnly(row.quiz_date),
      score: Number(row.score),
      total: Number(row.total),
      maxStreak: Number(row.max_streak),
    })),
  };
}

async function cleanupOld(days = 30) {
  const quiz = await db.execute(
    `DELETE FROM quiz_session WHERE created_at < DATE_SUB(NOW(), INTERVAL ${Number(days)} DAY)`
  );
  const checkins = await db.execute(
    `DELETE FROM community_checkin WHERE checkin_date < DATE_SUB(CURDATE(), INTERVAL ${Number(days)} DAY)`
  );
  return { quiz: Number(quiz.affectedRows || 0), checkins: Number(checkins.affectedRows || 0) };
}


const TYPED_LABELS = {
  guess_name: '这段片段的作品名是？',
  guess_category: '这段片段属于哪种作品分类？',
};
const CATEGORY_OPTIONS = ['完整作品', '片段草稿', '纯器乐', '其他'];
const CATEGORY_INDEX = { 1: 0, 2: 1, 3: 2 };

async function buildTypedQuestions(type, count) {
  if (!['guess_name', 'guess_category'].includes(type)) throw serviceUnavailable('该答题模式暂不可用');
  const demos = await eligibleDemos(Math.max(count * 3, count));
  if (demos.length < count) throw serviceUnavailable('题库暂未准备完成，等创作者们上传更多作品后再来吧');
  const titles = [...new Set(demos.map((item) => String(item.title || '').trim()).filter(Boolean))];
  if (type === 'guess_name' && titles.length < OPTION_COUNT) throw serviceUnavailable('猜歌名题库还不够丰富');
  const questions = [];
  for (const [index, demo] of demos.entries()) {
    if (questions.length >= count) break;
    const audioUrl = demo.audio_url;
    if (type === 'guess_name') {
      const correctLabel = String(demo.title || '').trim();
      const others = shuffle(titles.filter((title) => title !== correctLabel)).slice(0, OPTION_COUNT - 1);
      if (others.length < OPTION_COUNT - 1) continue;
      const options = shuffle([correctLabel, ...others]).map((label, optionIndex) => ({ optionId: optionIndex, label }));
      const correctOptionId = options.findIndex((item) => item.label === correctLabel);
      questions.push({ id: questions.length + 1, audioUrl, question: TYPED_LABELS.guess_name, options, correctOptionId });
    } else {
      const correctIndex = CATEGORY_INDEX[Number(demo.category)] ?? 3;
      const options = CATEGORY_OPTIONS.map((label, optionIndex) => ({ optionId: optionIndex, label }));
      questions.push({ id: questions.length + 1, audioUrl, question: TYPED_LABELS.guess_category, options, correctOptionId: correctIndex });
    }
  }
  if (questions.length < count) throw serviceUnavailable('题库暂时不足，等更多作品加入后再来吧');
  return questions;
}

async function createTypedSession(userId, type, count = DAILY_COUNT) {
  const size = Math.max(1, Math.min(PRACTICE_MAX, Number(count) || DAILY_COUNT));
  const questions = await buildTypedQuestions(type, size);
  const result = await db.execute(
    `INSERT INTO quiz_session (user_id, mode, quiz_type, questions, total)
     VALUES (?, 'practice', ?, ?, ?)`,
    [userId, type, JSON.stringify(questions), size]
  );
  return findSession(result.insertId, userId);
}

async function answerTyped(sessionId, userId, questionId, optionId) {
  const session = await findSession(sessionId, userId);
  if (!session) throw notFound('答题会话不存在');
  if (!['guess_name', 'guess_category'].includes(session.quiz_type)) throw notFound('答题类型不正确');
  if (Number(session.submitted) === 1) return { ...summary(session), finished: true, alreadySubmitted: true };
  const question = session.questions.find((item) => Number(item.id) === Number(questionId));
  if (!question) throw notFound('题目不存在');
  const selected = question.options.find((item) => Number(item.optionId) === Number(optionId));
  if (!selected) throw notFound('选项不存在');
  const answers = Array.isArray(session.answers) ? [...session.answers] : [];
  const existing = answers.find((item) => Number(item.questionId) === Number(questionId));
  if (existing) {
    return {
      correct: Boolean(existing.correct), correctOptionId: question.correctOptionId,
      selectedOptionId: Number(optionId), score: Number(session.score), total: Number(session.total),
      maxStreak: Number(session.max_streak), answered: answers.length, finished: Number(session.submitted) === 1, alreadyAnswered: true,
    };
  }
  const correct = Number(optionId) === Number(question.correctOptionId);
  answers.push({ questionId: Number(question.id), selectedOptionId: Number(optionId), correct, answeredAt: new Date().toISOString() });
  let streak = 0; let maxStreak = 0;
  for (const item of answers) { streak = item.correct ? streak + 1 : 0; maxStreak = Math.max(maxStreak, streak); }
  const score = answers.filter((item) => item.correct).length;
  const finished = answers.length >= Number(session.total);
  await db.execute(
    'UPDATE quiz_session SET answers = ?, score = ?, max_streak = ?, submitted = ?, updated_at = NOW() WHERE session_id = ?',
    [JSON.stringify(answers), score, maxStreak, finished ? 1 : 0, sessionId]
  );
  return {
    correct, correctOptionId: question.correctOptionId, selectedOptionId: Number(optionId),
    score, total: Number(session.total), maxStreak, answered: answers.length, finished,
  };
}

async function typedModes() {
  const { isEnabled } = require('../utils/features');
  return [
    { type: 'creator_guess', label: '听歌识创作者', enabled: true },
    { type: 'guess_name', label: '猜歌名', enabled: isEnabled('GUESS_NAME') },
    { type: 'guess_category', label: '猜分类', enabled: isEnabled('GUESS_CATEGORY') },
    { type: 'creator_custom', label: '创作者自定义', enabled: isEnabled('CREATOR_QUIZ') },
    { type: 'challenge', label: '主题专场', enabled: isEnabled('CHALLENGE_QUIZ') },
  ];
}

module.exports = {
  DAILY_COUNT,
  PRACTICE_MAX,
  todayKey,
  eligibleCount,
  getDaily,
  createPractice,
  answer,
  findDaily,
  summary,
  getMe,
  cleanupOld,
  buildTypedQuestions,
  createTypedSession,
  answerTyped,
  typedModes,
};
