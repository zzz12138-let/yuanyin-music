#!/usr/bin/env node
/**
 * v0.21 / v0.22 增量回归：通知 4 类、@ 精准跳转、私信作品卡片、举报闭环、
 * 敏感词拦截、社群只读期、帖子插作品、批量管理与发布限流。
 * 使用现有 demo / shanye / musheng / admin 账号。
 */
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000/api';
const db = require('../src/config/db');
let passed = 0;
let failed = 0;
const failures = [];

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
  return { status: res.status, body: json };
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


async function purgeTestCommunities() {
  const ids = await db.query(
    "SELECT community_id FROM community WHERE name LIKE 'v022 回归社群%' OR name LIKE 'v023 回归社群%' OR name LIKE 'v0231 置顶社群%'"
  );
  if (!ids.length) return;
  const marks = ids.map(() => '?').join(',');
  const args = ids.map((row) => row.community_id);
  await db.execute(
    `DELETE cl FROM comment_like cl JOIN comment c ON cl.comment_id = c.comment_id
     WHERE c.target_type = 2 AND c.target_id IN (SELECT post_id FROM community_post WHERE community_id IN (${marks}))`,
    args
  );
  await db.execute(`DELETE FROM comment WHERE target_type = 2 AND target_id IN (SELECT post_id FROM community_post WHERE community_id IN (${marks}))`, args);
  await db.execute(`DELETE FROM community_post_like WHERE post_id IN (SELECT post_id FROM community_post WHERE community_id IN (${marks}))`, args);
  await db.execute(`DELETE FROM community_post WHERE community_id IN (${marks})`, args);
  await db.execute(`DELETE FROM community_apply WHERE community_id IN (${marks})`, args);
  await db.execute(`DELETE FROM community_blacklist WHERE community_id IN (${marks})`, args);
  await db.execute(`DELETE FROM community_member WHERE community_id IN (${marks})`, args);
  await db.execute(`DELETE FROM community WHERE community_id IN (${marks})`, args);
}

async function login(username, password = '123456') {
  const res = await api('/auth/login', { method: 'POST', body: { loginType: 'username_password', username, password } });
  assert(res.status === 200 && res.body?.data?.token, `登录失败 ${username}`);
  return res.body.data.token;
}

(async () => {
  await purgeTestCommunities();
  await db.execute("DELETE FROM report WHERE description = 'v0.22 回归测试'");
  await db.execute("DELETE FROM notification WHERE content LIKE '%已提醒作者%'");
  const demo = await login('demo');
  const shanye = await login('shanye');
  const admin = await login('admin', (process.env.TEST_ADMIN_PASSWORD || ''));
  let commentId = null;
  let postId = null;
  let communityId = null;

  await run('消息中心 4 类 Tab 均可查询', async () => {
    for (const group of ['message', 'interaction', 'follow', 'system']) {
      const res = await api(`/notifications?group=${group}&page=1&pageSize=10`, { token: demo });
      assert(res.body?.code === 200, `${group} 查询失败`);
    }
    const bad = await api('/notifications?group=bad', { token: demo });
    assert(bad.body?.code === 400, '非法分类未被拒绝');
  });

  await run('评论 @ 用户并生成精准评论链接', async () => {
    const res = await api('/comments', {
      method: 'POST',
      token: demo,
      body: { targetType: 1, targetId: 10, content: '@[夜山](2) 想听听你的意见', mentions: [2] },
    });
    assert(res.body?.code === 200, res.body?.message);
    commentId = res.body.data.commentId;
    const notes = await api('/notifications?group=interaction&pageSize=20', { token: shanye });
    const hit = notes.body.data.list.find((item) => String(item.content || '').includes('想听听你的意见'));
    assert(hit && /comment=/.test(hit.link), '未生成带 comment 参数的通知链接');
  });

  await run('私信作品链接自动转作品卡片', async () => {
    const res = await api('/messages', { method: 'POST', token: demo, body: { toUserId: 2, content: '听听 https://yuanyin.test/demo/6' } });
    assert(res.body?.code === 200, res.body?.message);
    const list = await api('/messages/2?page=1', { token: demo });
    const hit = list.body.data.list.find((item) => String(item.content || '').includes('/demo/6'));
    assert(hit && Number(hit.message_type) === 2 && Number(hit.ref_id) === 6, '链接未转成作品卡片');
  });

  await run('敏感词命中直接拦截并写入记录', async () => {
    const res = await api('/comments', { method: 'POST', token: demo, body: { targetType: 1, targetId: 10, content: '加微信 领取福利' } });
    assert(res.body?.code === 400, '敏感词未被拦截');
    const logs = await api('/manage-inner/sensitive-logs?page=1', { token: admin });
    assert(logs.body?.code === 200 && logs.body.data.list.some((item) => item.content.includes('加微信')), '后台无拦截记录');
  });

  await run('举报提交后可在我的举报查看', async () => {
    const res = await api('/reports', { method: 'POST', token: demo, body: { targetType: 1, targetId: 10, reason: '垃圾广告', description: 'v0.22 回归测试' } });
    assert(res.body?.code === 200, res.body?.message);
    const mine = await api('/reports/mine?page=1', { token: demo });
    assert(mine.body.data.list.some((item) => item.description === 'v0.22 回归测试'), '我的举报缺少记录');
  });

  await run('后台处理举报并通知举报人', async () => {
    const mine = await api('/reports/mine?page=1', { token: demo });
    const target = mine.body.data.list.find((item) => item.description === 'v0.22 回归测试' && item.status === 0);
    assert(target, '没有待处理举报');
    const res = await api(`/manage-inner/reports/${target.report_id}`, {
      method: 'PUT',
      token: admin,
      body: { status: 1, remark: '已提醒作者', violationType: '垃圾广告', notifyReporter: true },
    });
    assert(res.body?.code === 200, res.body?.message);
    const notes = await api('/notifications?group=interaction&pageSize=20', { token: demo });
    const hit = notes.body.data.list.find((item) => String(item.content || '').includes('已提醒作者'));
    assert(hit && hit.link === '/my/reports', '举报人未收到处理通知');
  });

  await run('社群解散进入只读期且可撤销', async () => {
    const created = await api('/communities', {
      method: 'POST', token: demo,
      body: { name: `v022 回归社群${Date.now() % 100000}`, description: 'v022 回归测试', isPublic: 1, joinMode: 1 },
    });
    assert(created.body?.code === 200, created.body?.message);
    communityId = created.body.data.communityId;
    const joined = await api(`/communities/${communityId}/join`, { method: 'POST', token: shanye });
    assert(joined.body?.code === 200, joined.body?.message);
    const dissolved = await api(`/communities/${communityId}`, { method: 'DELETE', token: demo });
    assert(dissolved.body?.code === 200, dissolved.body?.message);
    const blocked = await api(`/communities/${communityId}/posts`, { method: 'POST', token: shanye, body: { content: '只读期发帖应失败' } });
    assert(blocked.body?.code === 403, '只读期仍可发帖');
    const cancel = await api(`/communities/${communityId}/dissolve/cancel`, { method: 'POST', token: demo });
    assert(cancel.body?.code === 200, cancel.body?.message);
  });

  await run('社群帖子插入作品并返回卡片数据', async () => {
    const detail = await api(`/communities/${communityId}`, { token: shanye });
    assert(detail.body?.code === 200, '夜山不是该社群成员或社群不可用');
    const res = await api(`/communities/${communityId}/posts`, {
      method: 'POST',
      token: shanye,
      body: { content: 'v0.22 帖子插入作品', demoId: 6 },
    });
    assert(res.body?.code === 200, res.body?.message);
    postId = res.body.data.postId;
    const posts = await api(`/communities/${communityId}/posts?page=1&pageSize=20`, { token: shanye });
    const hit = posts.body.data.list.find((item) => item.postId === postId);
    assert(hit?.demo?.demoId === 6 && hit.demo.title, '帖子未带作品卡片');
  });

  await run('后台批量作品操作并留痕', async () => {
    const res = await api('/manage-inner/demos/batch', { method: 'POST', token: admin, body: { ids: [10], action: 'public' } });
    assert(res.body?.code === 200, res.body?.message);
    const logs = await api('/manage-inner/logs?action=demo_batch_public&page=1', { token: admin });
    assert(logs.body?.code === 200 && logs.body.data.total >= 1, '批量操作未写入日志');
  });

  await run('发布类接口 1 分钟 10 次限流', async () => {
    const token = await login('musheng');
    const codes = [];
    for (let i = 0; i < 11; i += 1) {
      const res = await api('/messages', { method: 'POST', token, body: { toUserId: 7, content: `v022 限流测试 ${i}` } });
      codes.push(res.body?.code);
    }
    assert(codes.slice(0, 10).every((code) => code === 200), `前 10 次未通过：${codes.join(',')}`);
    assert(codes[10] === 429, `第 11 次未触发限流：${codes[10]}`);
  });

  // 清理本轮创建的可清理数据
  if (postId) await api(`/communities/posts/${postId}`, { method: 'DELETE', token: shanye }).catch(() => {});
  if (commentId) await api(`/comments/${commentId}`, { method: 'DELETE', token: demo }).catch(() => {});
  await api('/messages/conversations/2', { method: 'DELETE', token: demo }).catch(() => {});

  await purgeTestCommunities();
  await db.pool.end();
  console.log('--------------------------------');
  console.log(`总计 ${passed + failed}  通过 ${passed}  失败 ${failed}`);
  if (failures.length) {
    console.log(failures.join('\n'));
    process.exit(1);
  }
})().catch((err) => {
  console.error('v022-test 初始化失败：', err.message);
  process.exit(1);
});
