#!/usr/bin/env node
/**
 * v0.24 增量回归：听歌识创作者每日/练习/题库开关、人工精选、动态流、
 * 运营看板、社群签到、健康检查与 CSV 报表。
 */
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000/api';
const db = require('../src/config/db');

let passed = 0;
let failed = 0;
const failures = [];
const cleanup = { communityId: null, demoId: null };

async function api(path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}${path}`, { method, headers, body: payload });
  let json = null;
  try { json = await res.json(); } catch { json = null; }
  return { status: res.status, body: json, headers: res.headers, text: json ? null : await res.text().catch(() => '') };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function run(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed += 1;
    failures.push(`${name}：${err.message}`);
    console.log(`FAIL  ${name}：${err.message}`);
  }
}

async function login(username, password = '123456') {
  const res = await api('/auth/login', { method: 'POST', body: { loginType: 'username_password', username, password } });
  assert(res.status === 200 && res.body?.data?.token, `登录失败 ${username}`);
  return res.body.data.token;
}

async function purgeCommunities() {
  const ids = await db.query("SELECT community_id FROM community WHERE name LIKE 'v024 玩法社群%'");
  if (!ids.length) return;
  const marks = ids.map(() => '?').join(',');
  const args = ids.map((row) => row.community_id);
  await db.execute(`DELETE FROM comment WHERE target_type = 2 AND target_id IN (SELECT post_id FROM community_post WHERE community_id IN (${marks}))`, args);
  await db.execute(`DELETE FROM community_post_like WHERE post_id IN (SELECT post_id FROM community_post WHERE community_id IN (${marks}))`, args);
  await db.execute(`DELETE FROM community_post WHERE community_id IN (${marks})`, args);
  await db.execute(`DELETE FROM community_apply WHERE community_id IN (${marks})`, args);
  await db.execute(`DELETE FROM community_blacklist WHERE community_id IN (${marks})`, args);
  await db.execute(`DELETE FROM community_member WHERE community_id IN (${marks})`, args);
  await db.execute(`DELETE FROM community_checkin WHERE community_id IN (${marks})`, args);
  await db.execute(`DELETE FROM community WHERE community_id IN (${marks})`, args);
}

async function preClean() {
  await db.execute("DELETE FROM quiz_session WHERE user_id = (SELECT user_id FROM `user` WHERE username = 'demo')");
  await db.execute("UPDATE `user` SET allow_quiz = 1 WHERE username IN ('demo','shanye')");
  await db.execute("UPDATE music_demo SET is_featured = 0, featured_at = NULL WHERE demo_id IN (1,2,3,4,5,6)");
  await purgeCommunities();
}

async function postClean() {
  if (cleanup.communityId) {
    await api(`/communities/${cleanup.communityId}`, { method: 'DELETE', token: cleanup.demo }).catch(() => {});
  }
  if (cleanup.demoId) {
    await api(`/manage-inner/demos/${cleanup.demoId}/featured`, { method: 'PUT', token: cleanup.admin, body: { featured: 0 } }).catch(() => {});
  }
  await db.execute("DELETE FROM quiz_session WHERE user_id = (SELECT user_id FROM `user` WHERE username = 'demo')");
  await db.execute("UPDATE `user` SET allow_quiz = 1 WHERE username IN ('demo','shanye')");
  await db.execute("UPDATE music_demo SET is_featured = 0, featured_at = NULL WHERE demo_id IN (1,2,3,4,5,6)");
  await purgeCommunities();
}

(async () => {
  await preClean();
  const demo = await login('demo');
  const shanye = await login('shanye');
  const admin = await login('admin', (process.env.TEST_ADMIN_PASSWORD || ''));
  cleanup.demo = demo;
  cleanup.admin = admin;
  const demoUserId = (await api('/user/me', { token: demo })).body.data.userId;
  const demos = await api('/demos/mine/list?page=1&pageSize=20', { token: shanye });
  const publicDemo = (demos.body.data.list || []).find((item) => item.isPublic);
  assert(publicDemo, '缺少可用公开作品');

  try {
    await run('每日挑战：5 题、4 个选项、不泄露答案、答完返回成绩', async () => {
      const start = await api('/quiz/daily', { token: demo });
      assert(start.body?.code === 200 && start.body.data.participated === false, start.body?.message);
      const session = start.body.data;
      assert(session.questions.length === 5, '每日挑战不是 5 题');
      assert(session.questions.every((q) => q.options.length === 4), '题目选项不是 4 个');
      assert(session.questions.every((q) => q.correctUserId === undefined && q.demoId === undefined), '题目泄露了答案或作品标识');
      assert(session.questions.every((q) => q.audioUrl && q.clipSeconds === 15), '题目音频/片段不正确');
      for (const question of session.questions) {
        const answer = await api('/quiz/answer', {
          method: 'POST', token: demo,
          body: { sessionId: session.sessionId, questionId: question.questionId, optionUserId: question.options[0].userId },
        });
        assert(answer.body?.code === 200, answer.body?.message);
      }
      const done = await api('/quiz/daily', { token: demo });
      assert(done.body?.data?.participated === true, '每日挑战未记录为已完成');
      assert(done.body.data.result.total === 5, '每日挑战成绩总数错误');
      const again = await api('/quiz/answer', {
        method: 'POST', token: demo,
        body: { sessionId: session.sessionId, questionId: session.questions[0].questionId, optionUserId: session.questions[0].options[0].userId },
      });
      assert(again.body?.data?.alreadySubmitted === true, '重复提交未拦截');
      const me = await api('/quiz/me', { token: demo });
      assert(me.body.data.history.some((item) => item.date === new Date().toISOString().slice(0, 10)), '个人历史记录缺失');
    });

    await run('自由练习不限次数且不覆盖正式最高分', async () => {
      const before = await api('/quiz/me', { token: demo });
      const one = await api('/quiz/practice?count=3', { token: demo });
      const two = await api('/quiz/practice?count=3', { token: demo });
      assert(one.body?.code === 200 && two.body?.code === 200, '自由练习接口失败');
      assert(one.body.data.sessionId !== two.body.data.sessionId, '自由练习会话未重新生成');
      assert(one.body.data.questions.length === 3, '自由练习题量不正确');
      const after = await api('/quiz/me', { token: demo });
      assert(after.body.data.bestScore === before.body.data.bestScore, '自由练习污染了正式最高分');
    });

    await run('创作者关闭题库开关后题目池立即缩小，重新开启恢复', async () => {
      const off = await api('/quiz/setting', { method: 'PUT', token: shanye, body: { allowQuiz: false } });
      assert(off.body?.code === 200, off.body?.message);
      const healthOff = await api('/health');
      assert(healthOff.body.data.quiz.eligibleDemos === 4, `关闭后题库数量不正确：${healthOff.body.data.quiz.eligibleDemos}`);
      const on = await api('/quiz/setting', { method: 'PUT', token: shanye, body: { allowQuiz: true } });
      assert(on.body?.code === 200, on.body?.message);
      const healthOn = await api('/health');
      assert(healthOn.body.data.quiz.eligibleDemos === 6, '重新开启后题库未恢复');
    });

    await run('人工精选：标记、首页精选筛选、取消精选', async () => {
      cleanup.demoId = publicDemo.demoId;
      const mark = await api(`/manage-inner/demos/${publicDemo.demoId}/featured`, { method: 'PUT', token: admin, body: { featured: 1 } });
      assert(mark.body?.code === 200, mark.body?.message);
      const featured = await api('/demos?featured=1&page=1&pageSize=50', { token: demo });
      assert(featured.body.data.total >= 1, '精选列表为空');
      assert(featured.body.data.list.every((item) => item.isFeatured), '精选列表包含非精选作品');
      assert(featured.body.data.list.some((item) => item.demoId === publicDemo.demoId), '标记作品未进入精选列表');
      const unmark = await api(`/manage-inner/demos/${publicDemo.demoId}/featured`, { method: 'PUT', token: admin, body: { featured: 0 } });
      assert(unmark.body?.code === 200, unmark.body?.message);
      const empty = await api('/demos?featured=1&page=1&pageSize=50', { token: demo });
      assert(empty.body.data.total === 0, '取消精选后列表未清空');
    });

    await run('个人主页动态整合公开作品且过滤私密作品', async () => {
      const dynamics = await api(`/users/${publicDemo.userId}/dynamics?page=1&pageSize=50`, { token: demo });
      assert(dynamics.body?.code === 200, dynamics.body?.message);
      assert(dynamics.body.data.list.every((item) => ['demo', 'post', 'recruit'].includes(item.type)), '动态类型不正确');
      assert(dynamics.body.data.list.some((item) => item.type === 'demo' && item.id === publicDemo.demoId), '公开作品未进入动态');
      assert(!dynamics.body.data.list.some((item) => item.type === 'demo' && item.id === 11), '私密作品进入了动态');
    });

    await run('运营看板统计与 7 日趋势完整，CSV 可导出', async () => {
      const dashboard = await api('/manage-inner/dashboard', { token: admin });
      assert(dashboard.body?.code === 200, dashboard.body?.message);
      const data = dashboard.body.data;
      assert(Number(data.overview.totalUsers) >= 7, '总用户统计错误');
      assert(Array.isArray(data.trends.users) && data.trends.users.length === 7, '用户趋势不是 7 天');
      assert(Array.isArray(data.trends.demos) && data.trends.demos.length === 7, '作品趋势不是 7 天');
      const csvRes = await fetch(`${BASE}/manage-inner/reports/daily.csv`, { headers: { Authorization: `Bearer ${admin}` } });
      const csv = await csvRes.text();
      assert(csvRes.status === 200 && csv.includes('今日新增用户') && csv.includes('待处理举报'), 'CSV 内容不完整');
    });

    await run('社群每日签到一次，重复签到不重复累计', async () => {
      const created = await api('/communities', {
        method: 'POST', token: demo,
        body: { name: `v024 玩法社群${Date.now() % 10000}`, description: '签到回归', isPublic: 1, joinMode: 1 },
      });
      assert(created.body?.code === 200, created.body?.message);
      cleanup.communityId = created.body.data.communityId;
      await api(`/communities/${cleanup.communityId}/join`, { method: 'POST', token: shanye });
      const first = await api(`/communities/${cleanup.communityId}/checkin`, { method: 'POST', token: shanye });
      assert(first.body?.code === 200 && first.body.data.streak === 1, '首次签到失败');
      const second = await api(`/communities/${cleanup.communityId}/checkin`, { method: 'POST', token: shanye });
      assert(second.body?.code === 200 && second.body.data.justChecked === false && second.body.data.streak === 1, '重复签到被重复累计');
      const status = await api(`/communities/${cleanup.communityId}/checkin`, { token: shanye });
      assert(status.body.data.checkedInToday === true, '签到状态未同步');
    });

    await run('30 天清理接口可执行并返回玩法/签到统计', async () => {
      const cleanup = await api('/manage-inner/system/cleanup-expired', { method: 'POST', token: admin });
      assert(cleanup.body?.code === 200, cleanup.body?.message);
      assert(cleanup.body.data.quiz && typeof cleanup.body.data.quiz.quiz === 'number', '清理结果缺少玩法统计');
    });

    await run('健康检查包含玩法与定时任务状态', async () => {
      const health = await api('/health');
      assert(health.body?.data?.quiz?.ready === true, '玩法服务未就绪');
      assert(health.body.data.quiz.eligibleDemos >= 5, '题库数量不足');
      assert(health.body.data.jobs && health.body.data.jobs.cleanup, '定时任务状态缺失');
    });

    await run('普通用户不能访问运营统计或精选管理', async () => {
      const dashboard = await api('/manage-inner/dashboard', { token: demo });
      assert(dashboard.body?.code === 403, '普通用户可访问运营看板');
      const feature = await api(`/manage-inner/demos/${publicDemo.demoId}/featured`, { method: 'PUT', token: demo, body: { featured: 1 } });
      assert(feature.body?.code === 403, '普通用户可管理精选');
    });
  } finally {
    await postClean();
    await db.pool.end();
  }

  console.log('--------------------------------');
  console.log(`总计 ${passed + failed}  通过 ${passed}  失败 ${failed}`);
  if (failures.length) { console.log(failures.join('\n')); process.exit(1); }
})().catch(async (err) => {
  console.error('v024-test 初始化失败：', err.message);
  try { await postClean(); await db.pool.end(); } catch {}
  process.exit(1);
});
