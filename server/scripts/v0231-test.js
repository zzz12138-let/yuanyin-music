#!/usr/bin/env node
/**
 * v0.23.1 增量回归：评论字数/Emoji/@、10 秒幂等、举报 24h、合集回收站/分享、
 * 标签 7 天冷却、批量解封/恢复/取消举报、系统看板与数据导出、社群置顶 3 条。
 */
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000/api';
const db = require('../src/config/db');

let passed = 0;
let failed = 0;
const failures = [];
const cleanup = { comments: [], collections: [], communityId: null, postIds: [], reportId: null };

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
  return { status: res.status, body: json, replay: res.headers.get('x-idempotent-replay') };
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

async function preClean() {
  await db.execute("DELETE FROM comment WHERE content LIKE 'v0231%'");
  await db.execute("DELETE FROM report WHERE description LIKE 'v0231%'");
  await db.execute("DELETE FROM work_collection WHERE title LIKE 'v0231%'");
  await db.execute("DELETE FROM notification WHERE content LIKE '%v0231%'");
  await db.execute("UPDATE `user` SET creator_tags = NULL, creator_tags_updated_at = NULL WHERE username = 'demo'");
}

async function postClean() {
  for (const id of cleanup.comments) {
    await api(`/comments/${id}`, { method: 'DELETE', token: cleanup.ownerToken }).catch(() => {});
  }
  for (const id of cleanup.collections) {
    await api(`/collections/${id}`, { method: 'DELETE', token: cleanup.creatorToken }).catch(() => {});
    await api(`/collections/${id}/permanent`, { method: 'DELETE', token: cleanup.creatorToken }).catch(() => {});
  }
  if (cleanup.communityId) {
    await api(`/communities/${cleanup.communityId}`, { method: 'DELETE', token: cleanup.ownerToken }).catch(() => {});
  }
  await db.execute("DELETE FROM comment WHERE content LIKE 'v0231%'");
  await db.execute("DELETE FROM report WHERE description LIKE 'v0231%'");
  await db.execute("DELETE FROM work_collection WHERE title LIKE 'v0231%'");
  await db.execute("DELETE FROM notification WHERE content LIKE '%v0231%'");
  await db.execute("UPDATE `user` SET creator_tags = NULL, creator_tags_updated_at = NULL WHERE username = 'demo'");
}

(async () => {
  await purgeTestCommunities();
  await preClean();
  const demo = await login('demo');
  const shanye = await login('shanye');
  const admin = await login('admin', (process.env.TEST_ADMIN_PASSWORD || ''));
  cleanup.ownerToken = demo;
  cleanup.creatorToken = shanye;
  const demoUserId = (await api('/user/me', { token: demo })).body.data.userId;
  const shanyeMine = await api('/demos/mine/list?page=1&pageSize=20', { token: shanye });
  const demoA = (shanyeMine.body?.data?.list || []).find((item) => item.isPublic !== false && !item.isDeleted);
  assert(demoA, 'shanye 缺少公开作品');

  try {
    await run('评论 500/300 字限制、Emoji 存储与回复 @ 通知', async () => {
      const content = `v0231 Emoji 😀🎵 ${Date.now() % 10000}`;
      const created = await api('/comments', {
        method: 'POST', token: demo, body: { targetType: 1, targetId: demoA.demoId, content },
      });
      assert(created.body?.code === 200, created.body?.message);
      cleanup.comments.push(created.body.data.commentId);
      const list = await api(`/comments?targetType=1&targetId=${demoA.demoId}&page=1&pageSize=50`, { token: demo });
      const row = list.body?.data?.list?.find((item) => item.commentId === created.body.data.commentId);
      assert(row && row.content === content, 'Emoji 内容未正常存储/返回');

      const tooLong = await api('/comments', {
        method: 'POST', token: demo, body: { targetType: 1, targetId: demoA.demoId, content: '字'.repeat(501) },
      });
      assert(tooLong.body?.code === 400, '500 字上限未拦截');
      const replyTooLong = await api('/comments', {
        method: 'POST', token: shanye,
        body: { targetType: 1, targetId: demoA.demoId, content: '字'.repeat(301), parentId: created.body.data.commentId },
      });
      assert(replyTooLong.body?.code === 400, '楼中楼 300 字上限未拦截');

      const reply = await api('/comments', {
        method: 'POST', token: shanye,
        body: { targetType: 1, targetId: demoA.demoId, content: '@[体验听众](7) v0231 回复测试', parentId: created.body.data.commentId, mentions: [7] },
      });
      assert(reply.body?.code === 200, reply.body?.message);
      const notes = await api('/notifications?type=mention&page=1&pageSize=20', { token: demo });
      assert(notes.body?.data?.list?.some((item) => String(item.content).includes('v0231 回复测试')), '回复 @ 通知缺失');
    });

    await run('10 秒幂等：重复评论不重复写入', async () => {
      const content = `v0231 幂等 ${Date.now() % 10000}`;
      const first = await api('/comments', { method: 'POST', token: shanye, body: { targetType: 1, targetId: demoA.demoId, content } });
      const second = await api('/comments', { method: 'POST', token: shanye, body: { targetType: 1, targetId: demoA.demoId, content } });
      assert(first.body?.code === 200 && second.body?.code === 200, '幂等请求未成功');
      assert(first.body.data.commentId === second.body.data.commentId, '重复提交生成了不同评论');
      assert(second.replay === '1', '未命中幂等缓存');
      cleanup.comments.push(first.body.data.commentId);
      const list = await api(`/comments?targetType=1&targetId=${demoA.demoId}&page=1&pageSize=50`, { token: shanye });
      assert(list.body.data.list.filter((item) => item.content === content).length === 1, '重复评论写入了多条');
    });

    await run('同一内容 24 小时内只可举报一次', async () => {
      const first = await api('/reports', {
        method: 'POST', token: demo, body: { targetType: 1, targetId: demoA.demoId, reason: '其他', description: 'v0231 举报' },
      });
      assert(first.body?.code === 200, first.body?.message);
      const second = await api('/reports', {
        method: 'POST', token: demo, body: { targetType: 1, targetId: demoA.demoId, reason: '其他', description: 'v0231 举报' },
      });
      assert(second.body?.code === 400, '24 小时重复举报未拦截');
      const mine = await api('/reports/mine?page=1&pageSize=50', { token: demo });
      const row = mine.body?.data?.list?.find((item) => item.description === 'v0231 举报');
      assert(row, '举报记录未生成');
      cleanup.reportId = row.report_id;
    });

    await run('合集回收站占名额、永久删除释放，私密分享公开后失效', async () => {
      const created = await api('/collections', { method: 'POST', token: shanye, body: { title: 'v0231 回收站合集' } });
      assert(created.body?.code === 200, created.body?.message);
      const firstId = created.body.data.collectionId;
      cleanup.collections.push(firstId);
      const deleted = await api(`/collections/${firstId}`, { method: 'DELETE', token: shanye });
      assert(deleted.body?.code === 200, deleted.body?.message);
      const trash = await api('/collections/trash', { token: shanye });
      assert(trash.body?.data?.list?.some((item) => item.collectionId === firstId), '回收站未包含合集');
      const permanent = await api(`/collections/${firstId}/permanent`, { method: 'DELETE', token: shanye });
      assert(permanent.body?.code === 200, permanent.body?.message);

      const share = await api('/collections', { method: 'POST', token: shanye, body: { title: 'v0231 分享合集' } });
      assert(share.body?.code === 200, share.body?.message);
      const shareId = share.body.data.collectionId;
      cleanup.collections.push(shareId);
      const key = await api(`/collections/${shareId}/share`, { method: 'POST', token: shanye, body: { days: 1 } });
      assert(key.body?.code === 200 && key.body.data.shareKey, '分享链接未生成');
      const otherView = await api(`/collections/shared/${key.body.data.shareKey}`, { token: demo });
      assert(otherView.body?.code === 200 && otherView.body.data.isOwner === false, '他人无法通过分享链接查看');
      await api(`/collections/${shareId}`, { method: 'PUT', token: shanye, body: { title: 'v0231 分享合集', isPublic: true } });
      const expired = await api(`/collections/shared/${key.body.data.shareKey}`, { token: demo });
      assert(expired.body?.code === 404, '公开后分享链接未失效');
    });

    await run('创作者标签 7 天冷却', async () => {
      const first = await api('/user/tags', { method: 'PUT', token: demo, body: { tags: ['v0231甲'] } });
      assert(first.body?.code === 200, first.body?.message);
      const second = await api('/user/tags', { method: 'PUT', token: demo, body: { tags: ['v0231乙'] } });
      assert(second.body?.code === 400, '7 天冷却未拦截');
      const me = await api('/user/me', { token: demo });
      assert(me.body?.data?.tagCooldown?.allowed === false, '冷却状态未返回');
    });

    await run('后台批量解封、批量恢复与批量取消举报留痕', async () => {
      const mute = await api(`/manage-inner/users/${demoUserId}/status`, { method: 'PUT', token: admin, body: { status: 1 } });
      assert(mute.body?.code === 200, mute.body?.message);
      const unban = await api('/manage-inner/users/batch', { method: 'POST', token: admin, body: { ids: [demoUserId], action: 'unban' } });
      assert(unban.body?.code === 200, unban.body?.message);
      const users = await api(`/manage-inner/users?keyword=demo&page=1&pageSize=10`, { token: admin });
      assert(users.body?.data?.list?.some((item) => item.userId === demoUserId && Number(item.status) === 0), '批量解封未生效');
      const restore = await api('/manage-inner/demos/batch', { method: 'POST', token: admin, body: { ids: [demoA.demoId], action: 'restore' } });
      assert(restore.body?.code === 200, restore.body?.message);
      const dismiss = await api('/manage-inner/reports/batch', { method: 'POST', token: admin, body: { ids: [cleanup.reportId], action: 'dismiss' } });
      assert(dismiss.body?.code === 200, dismiss.body?.message);
    });

    await run('数据导出仅含本人敏感字段且不包含密码，系统看板可读', async () => {
      const exported = await api('/user/export', { token: demo });
      assert(exported.body?.code === 200, exported.body?.message);
      const data = exported.body.data;
      assert(data.account?.username === 'demo', '导出账号信息不正确');
      assert(Array.isArray(data.demos) && Array.isArray(data.comments) && Array.isArray(data.messages), '导出内容不完整');
      assert(!Object.prototype.hasOwnProperty.call(data.account, 'password'), '导出包含密码字段');
      const system = await api('/manage-inner/system', { token: admin });
      assert(system.body?.code === 200 && system.body.data.db === 'ok', '系统状态异常');
      assert(system.body.data.disk?.uploads && system.body.data.uptimeSeconds > 0, '磁盘/运行时长字段缺失');
      const denied = await api('/manage-inner/system', { token: demo });
      assert(denied.body?.code === 403, '普通用户可访问系统状态');
      const reset = await api('/manage-inner/system/reset-rate-limit', { method: 'POST', token: admin });
      assert(reset.body?.code === 200, reset.body?.message);
      const cleaned = await api('/manage-inner/system/cleanup-logs', { method: 'POST', token: admin });
      assert(cleaned.body?.code === 200, cleaned.body?.message);
    });

    await run('社群最多同时置顶 3 条', async () => {
      const created = await api('/communities', { method: 'POST', token: demo, body: { name: `v0231 置顶社群${Date.now() % 10000}`, description: '回归', isPublic: 1, joinMode: 1 } });
      assert(created.body?.code === 200, created.body?.message);
      cleanup.communityId = created.body.data.communityId;
      await api(`/communities/${cleanup.communityId}/join`, { method: 'POST', token: shanye });
      for (let i = 0; i < 4; i += 1) {
        const post = await api(`/communities/${cleanup.communityId}/posts`, { method: 'POST', token: shanye, body: { content: `v0231 置顶帖 ${i}` } });
        assert(post.body?.code === 200, post.body?.message);
        cleanup.postIds.push(post.body.data.postId);
        const pin = await api(`/communities/posts/${post.body.data.postId}/pin`, { method: 'PUT', token: demo, body: { pinned: true } });
        if (i < 3) assert(pin.body?.code === 200, `第 ${i + 1} 条置顶失败`);
        else assert(pin.body?.code === 400, '第 4 条置顶未拦截');
      }
      const unpin = await api(`/communities/posts/${cleanup.postIds[0]}/pin`, { method: 'PUT', token: demo, body: { pinned: false } });
      assert(unpin.body?.code === 200, unpin.body?.message);
      const repin = await api(`/communities/posts/${cleanup.postIds[3]}/pin`, { method: 'PUT', token: demo, body: { pinned: true } });
      assert(repin.body?.code === 200, '取消置顶后无法重新置顶');
    });
  } finally {
    await postClean();
    await db.pool.end();
  }

  console.log('--------------------------------');
  console.log(`总计 ${passed + failed}  通过 ${passed}  失败 ${failed}`);
  if (failures.length) { console.log(failures.join('\n')); process.exit(1); }
})().catch(async (err) => {
  console.error('v0231-test 初始化失败：', err.message);
  try { await postClean(); await db.pool.end(); } catch {}
  process.exit(1);
});
