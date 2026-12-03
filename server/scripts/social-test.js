#!/usr/bin/env node
/**
 * v0.20 第二阶段社交回归（19 项）。
 * 使用现有 demo / shanye / admin 账号，不创建新用户；社群与招募测试结束自动清理。
 */
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000/api';

let passed = 0;
let failed = 0;
const failures = [];

async function api(path, { method = 'GET', token, body, raw } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload = body;
  if (body && !raw) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}${path}`, { method, headers, body: payload });
  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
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

async function login(username, password) {
  const res = await api('/auth/login', {
    method: 'POST',
    body: { loginType: 'username_password', username, password },
  });
  assert(res.status === 200 && res.body?.data?.token, `登录失败 ${username}`);
  return res.body.data.token;
}

(async () => {
  const demo = await login('demo', '123456');
  const shanye = await login('shanye', '123456');
  const admin = await login('admin', (process.env.TEST_ADMIN_PASSWORD || ''));

  let communityId = null;
  let recruitId = null;
  let commentId = null;
  let reportId = null;

  await run('关注用户并返回正确状态', async () => {
    const res = await api('/follows/2', { method: 'POST', token: demo });
    assert(res.body?.code === 200, res.body?.message);
    const status = await api('/follows/2/status', { token: demo });
    assert(status.body.data.following === true, '关注状态未生效');
  });

  await run('关注动态按时间返回已关注作品', async () => {
    const res = await api('/follows/feed?page=1', { token: demo });
    assert(res.body?.code === 200 && Array.isArray(res.body.data.list), '动态列表异常');
  });

  await run('取消关注', async () => {
    const res = await api('/follows/2', { method: 'DELETE', token: demo });
    assert(res.body?.code === 200, res.body?.message);
    const status = await api('/follows/2/status', { token: demo });
    assert(status.body.data.following === false, '取消关注未生效');
  });

  await run('发布评论', async () => {
    const res = await api('/comments', {
      method: 'POST',
      token: demo,
      body: { targetType: 1, targetId: 1, content: 'social-test 评论' },
    });
    assert(res.body?.code === 200, res.body?.message);
    commentId = res.body.data.commentId;
  });

  await run('评论列表包含新评论', async () => {
    const res = await api('/comments?targetType=1&targetId=1&page=1', { token: demo });
    assert(res.body?.code === 200, res.body?.message);
    assert(res.body.data.list.some((item) => item.commentId === commentId), '列表缺少新评论');
  });

  await run('回复主评论（一级楼中楼）', async () => {
    const res = await api('/comments', {
      method: 'POST',
      token: demo,
      body: { targetType: 1, targetId: 1, content: 'social-test 回复', parentId: commentId },
    });
    assert(res.body?.code === 200, res.body?.message);
  });

  await run('评论点赞与取消点赞', async () => {
    const like = await api(`/comments/${commentId}/like`, { method: 'POST', token: shanye });
    assert(like.body?.code === 200, like.body?.message);
    const unlike = await api(`/comments/${commentId}/like`, { method: 'DELETE', token: shanye });
    assert(unlike.body?.code === 200, unlike.body?.message);
  });

  await run('发送私信并出现在会话列表', async () => {
    const res = await api('/messages', {
      method: 'POST',
      token: demo,
      body: { toUserId: 2, content: 'social-test 私信' },
    });
    assert(res.body?.code === 200, res.body?.message);
    const list = await api('/messages/conversations', { token: demo });
    assert(list.body.data.list.some((item) => item.peer.userId === 2), '会话列表缺少对方');
  });

  await run('读取单会话消息', async () => {
    const res = await api('/messages/2?page=1', { token: demo });
    assert(res.body?.code === 200 && res.body.data.list.length > 0, '消息列表为空');
  });

  await run('创建申请审核社群', async () => {
    const res = await api('/communities', {
      method: 'POST',
      token: demo,
      body: { name: `回归社群${Date.now() % 10000}`, joinMode: 3, isPublic: 1 },
    });
    assert(res.body?.code === 200, res.body?.message);
    communityId = res.body.data.communityId;
  });

  await run('提交入群申请', async () => {
    const res = await api(`/communities/${communityId}/apply`, {
      method: 'POST',
      token: shanye,
      body: { reason: 'social-test 申请' },
    });
    assert(res.body?.code === 200, res.body?.message);
  });

  await run('群主审核通过申请', async () => {
    const list = await api(`/communities/${communityId}/applies`, { token: demo });
    assert(list.body.data.list.length === 1, '申请列表异常');
    const res = await api(`/communities/${communityId}/applies/${list.body.data.list[0].apply_id}`, {
      method: 'PUT',
      token: demo,
      body: { status: 1 },
    });
    assert(res.body?.code === 200, res.body?.message);
  });

  await run('社群成员发布帖子', async () => {
    const res = await api(`/communities/${communityId}/posts`, {
      method: 'POST',
      token: shanye,
      body: { content: 'social-test 社群帖子' },
    });
    assert(res.body?.code === 200, res.body?.message);
    const posts = await api(`/communities/${communityId}/posts`, { token: demo });
    assert(posts.body.data.list.length === 1, '帖子列表异常');
  });

  await run('社群帖子评论', async () => {
    const posts = await api(`/communities/${communityId}/posts`, { token: demo });
    const postId = posts.body.data.list[0].postId;
    const res = await api('/comments', {
      method: 'POST',
      token: demo,
      body: { targetType: 2, targetId: postId, content: 'social-test 帖子评论' },
    });
    assert(res.body?.code === 200, res.body?.message);
  });

  await run('发布招募并提交合作申请', async () => {
    const res = await api('/recruits', {
      method: 'POST',
      token: shanye,
      body: { title: 'social-test 招募', content: '找一位编曲搭档', tags: ['编曲'] },
    });
    assert(res.body?.code === 200, res.body?.message);
    recruitId = res.body.data.recruitId;
    const apply = await api(`/recruits/${recruitId}/apply`, {
      method: 'POST',
      token: demo,
      body: { content: 'social-test 申请合作' },
    });
    assert(apply.body?.code === 200, apply.body?.message);
  });

  await run('全场景举报评论并人工处理', async () => {
    const res = await api('/reports', {
      method: 'POST',
      token: shanye,
      body: { targetType: 4, targetId: commentId, reason: '其他', description: 'social-test 举报' },
    });
    assert(res.body?.code === 200, res.body?.message);
    const list = await api('/manage-inner/reports?status=0', { token: admin });
    const report = list.body.data.list.find((item) => item.target_type === 4 && item.target_id === commentId);
    assert(report, '后台没有收到举报');
    reportId = report.report_id;
    const handled = await api(`/manage-inner/reports/${reportId}`, {
      method: 'PUT',
      token: admin,
      body: { status: 1 },
    });
    assert(handled.body?.code === 200, handled.body?.message);
  });

  await run('删除主评论同步删除楼中楼', async () => {
    const res = await api(`/comments/${commentId}`, { method: 'DELETE', token: demo });
    assert(res.body?.code === 200, res.body?.message);
    const list = await api('/comments?targetType=1&targetId=1&page=1&pageSize=50', { token: demo });
    assert(!list.body.data.list.some((item) => item.commentId === commentId), '主评论仍存在');
  });

  await run('删除招募', async () => {
    const res = await api(`/recruits/${recruitId}`, { method: 'DELETE', token: shanye });
    assert(res.body?.code === 200, res.body?.message);
  });

  await run('群主解散社群', async () => {
    const res = await api(`/communities/${communityId}`, { method: 'DELETE', token: demo });
    assert(res.body?.code === 200, res.body?.message);
  });

  // 清理会话
  await api('/messages/conversations/2', { method: 'DELETE', token: demo }).catch(() => {});

  console.log('--------------------------------');
  console.log(`总计 ${passed + failed}  通过 ${passed}  失败 ${failed}`);
  if (failures.length) {
    console.log(failures.join('\n'));
    process.exit(1);
  }
})().catch((err) => {
  console.error('social-test 初始化失败：', err.message);
  process.exit(1);
});
