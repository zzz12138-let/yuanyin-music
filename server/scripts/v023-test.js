#!/usr/bin/env node
/**
 * v0.23 增量回归：创作者标签、个人合集、招募多成品、敏感词管理、
 * 治理看板、社群精华/搜索。使用 demo / shanye / admin 账号。
 */
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000/api';
const db = require('../src/config/db');
let passed = 0;
let failed = 0;
const failures = [];
const cleanup = { collectionId: null, recruitId: null, communityId: null, postId: null, commentId: null };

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
function assert(condition, message) { if (!condition) throw new Error(message); }
async function run(name, fn) {
  try { await fn(); passed += 1; console.log(`PASS  ${name}`); }
  catch (err) { failed += 1; failures.push(`${name}：${err.message}`); console.log(`FAIL  ${name}：${err.message}`); }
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
  await db.execute("UPDATE `user` SET creator_tags = NULL, creator_tags_updated_at = NULL WHERE username = 'shanye'");
  await db.execute("DELETE FROM work_collection WHERE title LIKE 'v023 回归合集%'");
  const demo = await login('demo');
  const shanye = await login('shanye');
  const admin = await login('admin', (process.env.TEST_ADMIN_PASSWORD || ''));
  const creator = shanye;
  const other = demo;

  const mine = await api('/demos/mine/list?page=1&pageSize=20', { token: creator });
  const publicDemos = (mine.body?.data?.list || []).filter((item) => item.isPublic !== false && !item.isDeleted);
  const [demoA, demoB] = publicDemos;

  await run('创作者标签最多 3 个且校验长度/敏感词', async () => {
    const okRes = await api('/user/tags', { method: 'PUT', token: creator, body: { tags: ['器乐', '氛围', '作词'] } });
    assert(okRes.body?.code === 200, okRes.body?.message);
    const tooMany = await api('/user/tags', { method: 'PUT', token: creator, body: { tags: ['一', '二', '三', '四'] } });
    assert(tooMany.body?.code === 400, '超过 3 个标签未拦截');
    const tooLong = await api('/user/tags', { method: 'PUT', token: creator, body: { tags: ['超过八个字的创作标签'] } });
    assert(tooLong.body?.code === 400, '超长标签未拦截');
    const bad = await api('/user/tags', { method: 'PUT', token: creator, body: { tags: ['加微信'] } });
    assert(bad.body?.code === 400, '敏感标签未拦截');
    const me = await api('/user/me', { token: creator });
    assert(me.body?.data?.creatorTags?.length === 3, '标签未保存');
  });

  await run('合集默认私密，公开前他人不可见', async () => {
    const created = await api('/collections', { method: 'POST', token: creator, body: { title: 'v023 回归合集', description: '回归测试' } });
    assert(created.body?.code === 200, created.body?.message);
    cleanup.collectionId = created.body.data.collectionId;
    const detail = await api(`/collections/${cleanup.collectionId}`, { token: creator });
    assert(detail.body?.data?.isPublic === false, '合集未默认私密');
    const otherView = await api(`/collections/${cleanup.collectionId}`, { token: other });
    assert(otherView.body?.code === 403, '他人可查看私密合集');
    const updated = await api(`/collections/${cleanup.collectionId}`, { method: 'PUT', token: creator, body: { title: 'v023 回归合集', description: '公开测试', isPublic: true } });
    assert(updated.body?.code === 200, updated.body?.message);
    const visible = await api(`/collections/${cleanup.collectionId}`, { token: other });
    assert(visible.body?.code === 200, '公开后他人仍不可见');
  });

  await run('合集只能添加本人公开作品并可排序/移除', async () => {
    assert(demoA && demoB, 'demo 缺少两首公开作品');
    const addA = await api(`/collections/${cleanup.collectionId}/items`, { method: 'POST', token: creator, body: { demoId: demoA.demoId } });
    assert(addA.body?.code === 200, addA.body?.message);
    const addB = await api(`/collections/${cleanup.collectionId}/items`, { method: 'POST', token: creator, body: { demoId: demoB.demoId } });
    assert(addB.body?.code === 200, addB.body?.message);
    const otherDemo = await api('/demos/mine/list?page=1&pageSize=1', { token: other });
    const foreign = otherDemo.body?.data?.list?.[0];
    const denied = await api(`/collections/${cleanup.collectionId}/items`, { method: 'POST', token: creator, body: { demoId: 7 } });
    assert(denied.body?.code === 400, '可添加他人作品');
    const order = await api(`/collections/${cleanup.collectionId}/order`, { method: 'PUT', token: creator, body: { demoIds: [demoB.demoId, demoA.demoId] } });
    assert(order.body?.code === 200, order.body?.message);
    const detail = await api(`/collections/${cleanup.collectionId}`, { token: creator });
    assert(detail.body.data.items[0].demoId === demoB.demoId, '排序未生效');
    const removed = await api(`/collections/${cleanup.collectionId}/items/${demoB.demoId}`, { method: 'DELETE', token: creator });
    assert(removed.body?.code === 200, removed.body?.message);
  });

  await run('招募可关联多个本人成品，他人不可操作', async () => {
    const created = await api('/recruits', { method: 'POST', token: creator, body: { title: 'v023 回归招募', content: '寻找联合创作伙伴' } });
    assert(created.body?.code === 200, created.body?.message);
    cleanup.recruitId = created.body.data.recruitId;
    await api(`/recruits/${cleanup.recruitId}/status`, { method: 'PUT', token: creator, body: { status: 3 } });
    const set = await api(`/recruits/${cleanup.recruitId}/results`, {
      method: 'PUT', token: creator, body: { demoIds: [demoA.demoId, demoB.demoId] },
    });
    assert(set.body?.code === 200, set.body?.message);
    const detail = await api(`/recruits/${cleanup.recruitId}`, { token: creator });
    assert(detail.body.data.results.length === 2, '多成品未返回');
    const denied = await api(`/recruits/${cleanup.recruitId}/results`, { method: 'PUT', token: other, body: { demoIds: [demoA.demoId] } });
    assert(denied.body?.code === 403, '他人可修改成品关联');
  });

  await run('敏感词新增实时拦截，删除后恢复并留痕', async () => {
    const word = `v023违禁词${Date.now() % 1000}`;
    const add = await api('/manage-inner/sensitive-words', { method: 'POST', token: admin, body: { word, category: 2 } });
    assert(add.body?.code === 200, add.body?.message);
    const blocked = await api('/comments', { method: 'POST', token: creator, body: { targetType: 1, targetId: demoA.demoId, content: `${word} 测试` } });
    assert(blocked.body?.code === 400, '新增敏感词未实时生效');
    const logs = await api('/manage-inner/sensitive-logs?page=1&pageSize=5', { token: admin });
    assert(logs.body?.data?.list?.some((item) => item.matched_word === word), '拦截记录缺失');
    const words = await api(`/manage-inner/sensitive-words?keyword=${encodeURIComponent(word)}`, { token: admin });
    const hit = words.body?.data?.list?.find((item) => item.word === word);
    assert(hit, '敏感词列表缺失');
    const del = await api(`/manage-inner/sensitive-words/${hit.word_id}`, { method: 'DELETE', token: admin });
    assert(del.body?.code === 200, del.body?.message);
  });

  await run('治理看板仅管理员可用且字段完整', async () => {
    const res = await api('/manage-inner/dashboard', { token: admin });
    assert(res.body?.code === 200, res.body?.message);
    for (const key of ['pendingReports', 'todayReports', 'todayUsers', 'violationTypes', 'backup']) {
      assert(Object.prototype.hasOwnProperty.call(res.body.data, key), `看板缺少 ${key}`);
    }
    const denied = await api('/manage-inner/dashboard', { token: demo });
    assert(denied.body?.code === 403, '普通用户可访问看板');
  });

  await run('社群加精与站内搜索仅返回本社群内容', async () => {
    const created = await api('/communities', { method: 'POST', token: demo, body: { name: `v023 回归社群${Date.now() % 1000}`, description: '回归', isPublic: 1, joinMode: 1 } });
    assert(created.body?.code === 200, created.body?.message);
    cleanup.communityId = created.body.data.communityId;
    await api(`/communities/${cleanup.communityId}/join`, { method: 'POST', token: shanye });
    const keyword = `v023搜索${Date.now() % 1000}`;
    const post = await api(`/communities/${cleanup.communityId}/posts`, { method: 'POST', token: shanye, body: { content: `${keyword} 这是一条测试帖子` } });
    assert(post.body?.code === 200, post.body?.message);
    cleanup.postId = post.body.data.postId;
    const feature = await api(`/communities/posts/${cleanup.postId}/feature`, { method: 'PUT', token: demo, body: { featured: true } });
    assert(feature.body?.code === 200, feature.body?.message);
    const featured = await api(`/communities/${cleanup.communityId}/posts?featured=1&page=1&pageSize=20`, { token: shanye });
    assert(featured.body?.data?.list?.some((item) => item.postId === cleanup.postId && item.isFeatured), '精华列表未包含帖子');
    const searched = await api(`/communities/${cleanup.communityId}/posts?keyword=${encodeURIComponent(keyword)}`, { token: shanye });
    assert(searched.body?.data?.list?.every((item) => item.content.includes(keyword)), '搜索结果越界');
  });

  await run('@ 提及通知可按 mention 分类查询', async () => {
    const res = await api('/comments', {
      method: 'POST', token: creator,
      body: { targetType: 1, targetId: demoA.demoId, content: '@[体验听众](7) v023 提及测试', mentions: [7] },
    });
    assert(res.body?.code === 200, res.body?.message);
    cleanup.commentId = res.body.data.commentId;
    const notes = await api('/notifications?type=mention&page=1&pageSize=20', { token: other });
    assert(notes.body?.code === 200 && notes.body.data.list.some((item) => String(item.content).includes('v023 提及测试')), 'mention 通知缺失');
  });

  // 清理
  if (cleanup.postId) await api(`/communities/posts/${cleanup.postId}`, { method: 'DELETE', token: shanye }).catch(() => {});
  if (cleanup.commentId) await api(`/comments/${cleanup.commentId}`, { method: 'DELETE', token: creator }).catch(() => {});
  if (cleanup.recruitId) await api(`/recruits/${cleanup.recruitId}`, { method: 'DELETE', token: creator }).catch(() => {});
  if (cleanup.collectionId) {
    await api(`/collections/${cleanup.collectionId}`, { method: 'DELETE', token: creator }).catch(() => {});
    await api(`/collections/${cleanup.collectionId}/permanent`, { method: 'DELETE', token: creator }).catch(() => {});
  }
  if (cleanup.communityId) await api(`/communities/${cleanup.communityId}`, { method: 'DELETE', token: demo }).catch(() => {});

  await purgeTestCommunities();
  await db.pool.end();
  console.log('--------------------------------');
  console.log(`总计 ${passed + failed}  通过 ${passed}  失败 ${failed}`);
  if (failures.length) { console.log(failures.join('\n')); process.exit(1); }
})().catch((err) => {
  console.error('v023-test 初始化失败：', err.message);
  process.exit(1);
});
