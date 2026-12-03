#!/usr/bin/env node
/** v0.27 增量回归：自定义答题、挑战答题、共创接力、大模型助手、开关、举报与清理。 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000/api';
const db = require('../src/config/db');
const { removeUploadByUrl } = require('../src/utils/fileCleanup');
const AUDIO = path.join(__dirname, '..', 'uploads', 'audio', 'demo-1.wav');
const START = new Date();
let adminToken, shanyeToken, demoToken, mushengToken, bantangToken, yehangToken;
let challengeId = null;
let relayId = null;
let communityId = null;
let creatorQuizId = null;
let challengeQuizId = null;
let aiGenerationId = null;
let passed = 0; let failed = 0; const failures = [];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function assert(c, m) { if (!c) throw new Error(m); }
async function run(name, fn) {
  try { await fn(); passed += 1; console.log(`PASS  ${name}`); }
  catch (e) { failed += 1; failures.push(`${name}：${e.message}`); console.log(`FAIL  ${name}：${e.message}`); }
}
async function api(p, { method = 'GET', token, body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(`${BASE}${p}`, { method, headers, body: payload });
  const text = await res.text(); let json = null;
  try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, body: json, text };
}
async function login(username, password = '123456') {
  const r = await api('/auth/login', { method: 'POST', body: { loginType: 'username_password', username, password } });
  assert(r.status === 200 && r.body?.data?.token, `登录失败：${username}`);
  return r.body.data.token;
}
function audioForm(name = 'v027.wav') {
  const form = new FormData();
  form.append('audio', new Blob([fs.readFileSync(AUDIO)], { type: 'audio/wav' }), name);
  return form;
}
function iso(offsetMs) { return new Date(Date.now() + offsetMs).toISOString(); }

async function clean() {
  const segments = await db.query('SELECT audio_url FROM relay_segment').catch(() => []);
  for (const row of segments) removeUploadByUrl(row.audio_url);
  await db.execute('DELETE FROM quiz_session WHERE mode = \'practice\' AND created_at >= DATE_SUB(NOW(), INTERVAL 1 DAY)');
  await db.execute('DELETE FROM creator_quiz_attempt');
  await db.execute('DELETE FROM creator_quiz');
  await db.execute('DELETE FROM challenge_quiz_attempt');
  await db.execute('DELETE FROM challenge_quiz');
  await db.execute('DELETE FROM relay_segment');
  await db.execute('DELETE FROM relay_participant');
  await db.execute('DELETE FROM relay_activity');
  await db.execute('DELETE FROM challenges');
  await db.execute('DELETE FROM challenge_entries');
  await db.execute('DELETE FROM community_checkin WHERE community_id IN (SELECT community_id FROM community WHERE name LIKE "v027%")');
  await db.execute('DELETE FROM community_member WHERE community_id IN (SELECT community_id FROM community WHERE name LIKE "v027%")');
  await db.execute('DELETE FROM community WHERE name LIKE "v027%"');
  await db.execute('DELETE FROM report WHERE target_type >= 9');
  await db.execute("DELETE FROM notification WHERE type IN ('quiz','relay','challenge','guestbook') OR title = '进阶助手额度已用完'");
  await db.execute('DELETE FROM ai_call_log');
  await db.execute('DELETE FROM ai_generation');
  await db.execute('DELETE FROM feature_metrics_daily WHERE metric_key LIKE "creator_quiz%" OR metric_key LIKE "challenge_quiz%" OR metric_key LIKE "relay_%"');
  await db.execute('UPDATE music_demo SET is_public = 1 WHERE demo_id = 1');
  await db.execute('UPDATE `user` SET quiz_notify = 1 WHERE user_id = 2');
  await db.execute("UPDATE system_setting SET setting_value = '0' WHERE setting_key = 'ai_enabled'");
  await db.execute("UPDATE system_setting SET setting_value = '' WHERE setting_key = 'ai_api_key'");
  await db.execute("UPDATE system_setting SET setting_value = 'https://api.openai.com/v1' WHERE setting_key = 'ai_base_url'");
  await db.execute("UPDATE system_setting SET setting_value = 'gpt-4o-mini' WHERE setting_key = 'ai_model'");
  await db.execute("UPDATE system_setting SET setting_value = '10' WHERE setting_key = 'ai_daily_limit'");
  for (const name of ['CREATOR_QUIZ','CHALLENGE_QUIZ','RELAY','AI_ASSISTANT']) {
    await db.execute("UPDATE system_setting SET setting_value = '1' WHERE setting_key = CONCAT('feature_', ?)", [name]);
  }
}
async function setFeature(name, enabled) {
  const r = await api('/manage-inner/features', { method: 'PUT', token: adminToken, body: { name, enabled } });
  assert(r.body?.code === 200, r.body?.message || '切换开关失败');
}

(async () => {
  await clean();
  adminToken = await login('admin', (process.env.TEST_ADMIN_PASSWORD || ''));
  shanyeToken = await login('shanye');
  demoToken = await login('demo');
  mushengToken = await login('musheng');
  bantangToken = await login('bantang');
  yehangToken = await login('yehang');

  const mock = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: '方向一：夜色里的回声\n方向二：缓慢升起的旋律\n方向三：留给听众的空白' } }] }));
    });
  });
  await new Promise((resolve) => mock.listen(3999, resolve));

  try {
    await run('健康检查与功能开关包含 v0.27', async () => {
      const r = await api('/health');
      assert(r.body.data.version === '0.27.0', '版本号不是 0.27.0');
      for (const key of ['CREATOR_QUIZ','CHALLENGE_QUIZ','RELAY','AI_ASSISTANT','GUESS_NAME','GUESS_CATEGORY']) assert(r.body.data.features[key] === true, `缺少开关 ${key}`);
      const flags = await api('/manage-inner/features', { token: adminToken });
      assert(flags.body.data.list.length === 13, '后台开关列表不完整');
    });


    await run('统一答题：猜歌名/猜分类可玩，题目不含作品ID，选项不泄露答案', async () => {
      for (const type of ['guess_name', 'guess_category']) {
        const r = await api(`/quiz/guess?type=${type}&count=2`, { token: demoToken });
        assert(r.body.code === 200 && r.body.data.questions.length === 2, `${type} 题目生成失败`);
        const q = r.body.data.questions[0];
        assert(!('demoId' in q) && !('correctOptionId' in q), `${type} 泄露题目标识或答案`);
        const a = await api('/quiz/typed/answer', { method: 'POST', token: demoToken, body: { sessionId: r.body.data.sessionId, questionId: q.questionId, optionId: q.options[0].optionId } });
        assert(a.body.code === 200 && typeof a.body.data.correct === 'boolean', `${type} 答题失败`);
      }
    });

    await run('自定义答题：仅作者可出题，单作品最多 5 道，接口不泄露 demoId', async () => {
      const denied = await api('/demos/1/quiz', { method: 'POST', token: demoToken, body: { question: '越权题', options: ['A','B','C','D'], correctIndex: 0 } });
      assert(denied.body.code === 404 || denied.body.code === 403, '非作者可以出题');
      const first = await api('/demos/1/quiz', { method: 'POST', token: shanyeToken, body: { question: '这段旋律更接近哪种情绪？', options: ['温柔','热烈','孤独','俏皮'], correctIndex: 0 } });
      assert(first.body.code === 200, first.body.message);
      creatorQuizId = first.body.data.quizId;
      for (let i = 2; i <= 5; i += 1) {
        const r = await api('/demos/1/quiz', { method: 'POST', token: shanyeToken, body: { question: `补充题 ${i}`, options: [`甲${i}`,`乙${i}`,`丙${i}`,`丁${i}`], correctIndex: i % 4 } });
        assert(r.body.code === 200, `第 ${i} 题创建失败`);
      }
      const sixth = await api('/demos/1/quiz', { method: 'POST', token: shanyeToken, body: { question: '第六题', options: ['A','B','C','D'], correctIndex: 0 } });
      assert(sixth.body.code === 400, '第 6 题未被拦截');
      const list = await api('/demos/1/quiz', { token: demoToken });
      assert(list.body.data.list[0].question && !('demoId' in list.body.data.list[0]) && !('correctIndex' in list.body.data.list[0]), '公共题目泄露答题信息');
      assert(list.body.data.list.length === 5, '题目数量不正确');
    });

    await run('自定义答题：答题反馈、正确率统计、私密作品失效', async () => {
      const wrong = await api(`/demos/1/quiz/${creatorQuizId}/answer`, { method: 'POST', token: demoToken, body: { selectedIndex: 1 } });
      assert(wrong.body.code === 200 && wrong.body.data.correct === false && wrong.body.data.correctIndex === 0, '错误答案解析不正确');
      const right = await api(`/demos/1/quiz/${creatorQuizId}/answer`, { method: 'POST', token: demoToken, body: { selectedIndex: 0 } });
      assert(right.body.code === 200 && right.body.data.correct === true, '正确答案提交失败');
      const stats = await api('/demos/1/quiz/stats', { token: shanyeToken });
      assert(stats.body.data.total === 2 && stats.body.data.correct === 1 && stats.body.data.rate === 50, '正确率统计不正确');
      const forbidden = await api('/demos/1/quiz/stats', { token: demoToken });
      assert(forbidden.body.code === 403 || forbidden.body.code === 404, '非作者能看到正确率');
      await api('/demos/1/status', { method: 'PUT', token: shanyeToken, body: { isPublic: false } });
      const privateList = await api('/demos/1/quiz', { token: demoToken });
      const privateAnswer = await api(`/demos/1/quiz/${creatorQuizId}/answer`, { method: 'POST', token: demoToken, body: { selectedIndex: 0 } });
      assert(privateList.body.code === 404 || privateList.body.code === 403, '私密作品题目仍可见');
      assert(privateAnswer.body.code === 404 || privateAnswer.body.code === 403, '私密作品题目仍可答');
      await api('/demos/1/status', { method: 'PUT', token: shanyeToken, body: { isPublic: true } });
    });

    await run('自定义答题：答对通知可在设置中关闭', async () => {
      await api('/user/quiz-notify', { method: 'PUT', token: shanyeToken, body: { enabled: false } });
      const before = await db.query("SELECT COUNT(*) AS total FROM notification WHERE user_id = 2 AND type = 'quiz'");
      await api(`/demos/1/quiz/${creatorQuizId}/answer`, { method: 'POST', token: demoToken, body: { selectedIndex: 0 } });
      const off = await db.query("SELECT COUNT(*) AS total FROM notification WHERE user_id = 2 AND type = 'quiz'");
      assert(Number(off[0].total) === Number(before[0].total), '关闭后仍收到通知');
      await api('/user/quiz-notify', { method: 'PUT', token: shanyeToken, body: { enabled: true } });
      await api(`/demos/1/quiz/${creatorQuizId}/answer`, { method: 'POST', token: demoToken, body: { selectedIndex: 0 } });
      const on = await db.query("SELECT COUNT(*) AS total FROM notification WHERE user_id = 2 AND type = 'quiz'");
      assert(Number(on[0].total) > Number(off[0].total), '开启后没有收到通知');
    });

    await run('挑战答题：从投稿生成、个人成绩、非管理员拦截', async () => {
      const created = await api('/manage-inner/challenges', { method: 'POST', token: adminToken, body: { title: 'v027测试活动', intro: '活动答题测试', tag: 'v027test', startAt: iso(-3600000), endAt: iso(86400000) } });
      assert(created.body.code === 200, created.body.message);
      challengeId = created.body.data.id;
      for (const [token, demoId] of [[shanyeToken, 1], [mushengToken, 2], [bantangToken, 3], [yehangToken, 4]]) {
        const entry = await api(`/challenges/${challengeId}/entries`, { method: 'POST', token, body: { demoId } });
        assert(entry.body.code === 200, `投稿失败：${demoId}`);
      }
      const denied = await api(`/manage-inner/challenges/${challengeId}/quiz/generate`, { method: 'POST', token: demoToken, body: {} });
      assert(denied.body.code === 403, '非管理员可以生成题目');
      const generated = await api(`/manage-inner/challenges/${challengeId}/quiz/generate`, { method: 'POST', token: adminToken, body: { count: 10 } });
      assert(generated.body.code === 200 && generated.body.data.created === 4, generated.body.message);
      challengeQuizId = generated.body.data.list[0].quizId;
      const publicList = await api(`/challenges/${challengeId}/quiz`, { token: demoToken });
      assert(publicList.body.data.list.length === 4 && !('correctIndex' in publicList.body.data.list[0]), '挑战题目泄露答案');
      const answer = await api(`/challenges/${challengeId}/quiz/answer`, { method: 'POST', token: demoToken, body: { quizId: challengeQuizId, selectedIndex: 0 } });
      assert(answer.body.code === 200 && answer.body.data.personal.total === 4, '挑战答题提交失败');
      const adminList = await api(`/manage-inner/challenges/${challengeId}/quiz`, { token: adminToken });
      assert(adminList.body.data.list.length === 4 && adminList.body.data.stats.attempts === 1, '后台题目或统计不正确');
      await api(`/manage-inner/challenges/${challengeId}`, { method: 'PUT', token: adminToken, body: { status: 2 } });
      const blocked = await api(`/manage-inner/challenges/${challengeId}/quiz/generate`, { method: 'POST', token: adminToken, body: {} });
      assert(blocked.body.code === 400, '活动结束后仍可生成题目');
    });

    await run('共创接力：全站发起、报名顺序、跳棒拦截、完成与版权提示', async () => {
      const created = await api('/manage-inner/relays', { method: 'POST', token: adminToken, body: { title: 'v027接力测试', intro: '一人一棒完成一段作品', rules: '每段不超过 90 秒', barsTotal: 2, startAt: iso(-1000), endAt: iso(86400000) } });
      assert(created.body.code === 200, created.body.message);
      relayId = created.body.data.id;
      const nonAdmin = await api('/manage-inner/relays', { method: 'POST', token: demoToken, body: { title: '越权', intro: '越权', barsTotal: 2, startAt: iso(0), endAt: iso(1000) } });
      assert(nonAdmin.body.code === 403, '普通用户可以发起全站接力');
      const j1 = await api(`/relays/${relayId}/join`, { method: 'POST', token: shanyeToken });
      const j2 = await api(`/relays/${relayId}/join`, { method: 'POST', token: demoToken });
      assert(j1.body.data.queueNo === 1 && j2.body.data.queueNo === 2, '报名顺序不正确');
      const skip = await api(`/relays/${relayId}/segments`, { method: 'POST', token: demoToken, form: audioForm() });
      assert(skip.body.code === 403, '跳棒提交未拦截');
      const s1 = await api(`/relays/${relayId}/segments`, { method: 'POST', token: shanyeToken, form: audioForm('relay-1.wav') });
      assert(s1.body.code === 200 && s1.body.data.barNo === 1, '第一棒提交失败');
      const late = await api(`/relays/${relayId}/join`, { method: 'POST', token: bantangToken });
      assert(late.body.code === 400, '接力开始后仍可报名');
      const s2 = await api(`/relays/${relayId}/segments`, { method: 'POST', token: demoToken, form: audioForm('relay-2.wav') });
      assert(s2.body.code === 200 && s2.body.data.barNo === 2, '第二棒提交失败');
      const detail = await api(`/relays/${relayId}`, { token: demoToken });
      assert(detail.body.data.activity.status === 2 && detail.body.data.segments.length === 2, '接力完成状态不正确');
      assert(!('rank' in detail.body.data.activity) && !('score' in detail.body.data.activity), '接力出现了排名/评分字段');
    });

    await run('共创接力：社群发起、成员可见、非成员拦截', async () => {
      const created = await api('/communities', { method: 'POST', token: shanyeToken, body: { name: 'v027接力社群', description: '接力测试社群', joinMode: 1, isPublic: 1 } });
      assert(created.body.code === 200, created.body.message);
      communityId = created.body.data.communityId;
      const joined = await api(`/communities/${communityId}/join`, { method: 'POST', token: demoToken });
      assert(joined.body.code === 200, joined.body.message);
      const rc = await api(`/communities/${communityId}/relays`, { method: 'POST', token: shanyeToken, body: { title: 'v027社群接力', intro: '社群内部接力', barsTotal: 2, startAt: iso(-1000), endAt: iso(86400000) } });
      assert(rc.body.code === 200, rc.body.message);
      const list = await api(`/communities/${communityId}/relays`, { token: demoToken });
      assert(list.body.code === 200 && list.body.data.list.length === 1, '社群接力列表不正确');
      const denied = await api(`/communities/${communityId}/relays`, { token: bantangToken });
      assert(denied.body.code === 403, '非成员可以查看社群接力');
    });

    await run('大模型助手：配置、额度、成功、超额与关闭总开关', async () => {
      const before = await api('/ai/status', { token: demoToken });
      assert(before.body.data.configured === false || before.body.data.enabled === false, '默认 AI 状态不正确');
      const configured = await api('/manage-inner/ai/config', { method: 'PUT', token: adminToken, body: { enabled: true, provider: 'openai-compatible', baseUrl: 'http://127.0.0.1:3999/v1', model: 'mock-v027', dailyLimit: 2, apiKey: 'sk-v027-test' } });
      assert(configured.body.code === 200 && configured.body.data.hasKey === true, configured.body.message);
      const status = await api('/ai/status', { token: demoToken });
      assert(status.body.data.enabled === true && status.body.data.quota.remaining === 2, 'AI 额度初始化不正确');
      const one = await api('/ai/lyrics_polish', { method: 'POST', token: demoToken, body: { lyrics: '夜色落在窗台，风把旧信翻开', style: '民谣' } });
      assert(one.body.code === 200 && one.body.data.content.includes('方向一'), one.body.message);
      aiGenerationId = one.body.data.generationId;
      const two = await api('/ai/inspiration', { method: 'POST', token: demoToken, body: { keywords: '末班车', mood: '温柔' } });
      assert(two.body.code === 200, '第二次调用失败');
      const three = await api('/ai/copywriting', { method: 'POST', token: demoToken, body: { title: '夜色', text: '一段简介' } });
      assert(three.body.code === 429, '第 3 次调用未超额拦截');
      const toolQuota = await api('/tools/quota', { token: demoToken });
      assert(toolQuota.body.data.tags <= 10, '本地工具箱额度被 AI 影响');
      await setFeature('AI_ASSISTANT', false);
      const off = await api('/ai/lyrics_polish', { method: 'POST', token: demoToken, body: { lyrics: '测试' } });
      assert(off.body.code === 503, '关闭 AI 总开关后接口未拦截');
      await setFeature('AI_ASSISTANT', true);
    });

    await run('举报：自定义题目、接力片段、AI 结果、挑战题目', async () => {
      const q = await api('/reports', { method: 'POST', token: demoToken, body: { targetType: 9, targetId: creatorQuizId, reason: '其他', description: '测试举报题目' } });
      assert(q.body.code === 200, q.body.message);
      const seg = await api('/relays/' + relayId, { token: demoToken });
      const segmentId = seg.body.data.segments[0].segmentId;
      const s = await api('/reports', { method: 'POST', token: demoToken, body: { targetType: 10, targetId: segmentId, reason: '其他', description: '测试举报片段' } });
      assert(s.body.code === 200, s.body.message);
      const a = await api('/reports', { method: 'POST', token: shanyeToken, body: { targetType: 11, targetId: aiGenerationId, reason: '其他', description: '测试举报 AI' } });
      assert(a.body.code === 200, a.body.message);
      const c = await api('/reports', { method: 'POST', token: demoToken, body: { targetType: 12, targetId: challengeQuizId, reason: '其他', description: '测试举报挑战题' } });
      assert(c.body.code === 200, c.body.message);
    });

    await run('运行时功能开关立即拦截并恢复', async () => {
      await setFeature('CREATOR_QUIZ', false);
      const off = await api('/demos/1/quiz', { token: demoToken });
      assert(off.body.code === 503, '关闭自定义答题后未拦截');
      await setFeature('CREATOR_QUIZ', true);
      await setFeature('RELAY', false);
      const relayOff = await api('/relays', { token: demoToken });
      assert(relayOff.body.code === 503, '关闭接力后未拦截');
      await setFeature('RELAY', true);
      const health = await api('/health');
      assert(health.body.data.features.CREATOR_QUIZ === true && health.body.data.features.RELAY === true, '开关恢复失败');
    });

    await run('v0.27 数据清理任务删除 30 天前答题、AI 记录并归档过期接力', async () => {
      await db.execute("INSERT INTO creator_quiz_attempt (quiz_id, demo_id, user_id, selected_index, is_correct, created_at) VALUES (?, 1, 2, 0, 1, DATE_SUB(NOW(), INTERVAL 40 DAY))", [creatorQuizId]);
      await db.execute("INSERT INTO ai_call_log (user_id, capability, status, created_at) VALUES (2, 'lyrics_polish', 'success', DATE_SUB(NOW(), INTERVAL 40 DAY))");
      await db.execute("INSERT INTO relay_activity (initiator_type, owner_id, title, intro, bars_total, status, start_at, end_at) VALUES (1, 1, 'v027过期接力', '过期', 2, 1, DATE_SUB(NOW(), INTERVAL 10 DAY), DATE_SUB(NOW(), INTERVAL 9 DAY))");
      const cleaned = await api('/manage-inner/system/cleanup-expired', { method: 'POST', token: adminToken });
      assert(cleaned.body.code === 200, cleaned.body.message);
      const attempts = await db.query('SELECT COUNT(*) AS total FROM creator_quiz_attempt WHERE quiz_id = ? AND created_at < DATE_SUB(NOW(), INTERVAL 30 DAY)', [creatorQuizId]);
      const logs = await db.query("SELECT COUNT(*) AS total FROM ai_call_log WHERE created_at < DATE_SUB(NOW(), INTERVAL 30 DAY)");
      const relay = await db.query("SELECT status FROM relay_activity WHERE title = 'v027过期接力' LIMIT 1");
      assert(Number(attempts[0].total) === 0 && Number(logs[0].total) === 0, '30 天清理未生效');
      assert(relay[0] && Number(relay[0].status) === 3, '过期接力未归档');
    });
  } finally {
    await new Promise((resolve) => mock.close(resolve));
    await clean();
    await db.pool.end();
  }
  console.log('--------------------------------');
  console.log(`总计 ${passed + failed}  通过 ${passed}  失败 ${failed}`);
  if (failures.length) { console.log(failures.join('\n')); process.exit(1); }
})().catch(async (e) => { console.error('v027-test 初始化失败：', e.message); try { await clean(); await db.pool.end(); } catch { /* ignore */ } process.exit(1); });
