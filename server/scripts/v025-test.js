#!/usr/bin/env node
/** v0.25 增量回归：版本、留言板、备注、工具、挑战、聚合、手记与开关。 */
const fs = require('fs');
const path = require('path');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000/api';
const db = require('../src/config/db');
const AUDIO = path.join(__dirname, '..', 'uploads', 'audio', 'demo-1.wav');
let demoToken, shanyeToken, adminToken;
let passed = 0; let failed = 0; const failures = [];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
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
function assert(c, m) { if (!c) throw new Error(m); }
async function run(name, fn) { try { await fn(); passed += 1; console.log(`PASS  ${name}`); } catch (e) { failed += 1; failures.push(`${name}：${e.message}`); console.log(`FAIL  ${name}：${e.message}`); } }
async function login(username, password = '123456') {
  const r = await api('/auth/login', { method: 'POST', body: { loginType: 'username_password', username, password } });
  assert(r.status === 200 && r.body?.data?.token, `登录失败：${username}`);
  return r.body.data.token;
}
function audioForm() {
  const form = new FormData();
  form.append('audio', new Blob([fs.readFileSync(AUDIO)], { type: 'audio/wav' }), 'v025-test.wav');
  return form;
}
async function cleanupFiles() {
  const rows = await db.query('SELECT audio_url FROM demo_versions WHERE demo_id = 1');
  for (const row of rows) {
    const rel = String(row.audio_url || '').replace('/uploads', '');
    if (rel.includes('/audio/')) fs.unlink(path.join(__dirname, '..', 'uploads', rel), () => {});
  }
}
async function clean() {
  await cleanupFiles();
  await db.execute('DELETE FROM demo_versions WHERE demo_id = 1');
  await db.execute('UPDATE music_demo SET current_version = 1, is_public = 1, is_blocked = 0 WHERE demo_id = 1');
  await db.execute('DELETE FROM creator_guestbook WHERE owner_id = 2');
  await db.execute('UPDATE `user` SET guestbook_enabled = 1 WHERE user_id IN (2,7)');
  await db.execute('DELETE FROM collection_notes WHERE user_id = 7');
  await db.execute('DELETE FROM challenge_entries');
  await db.execute('DELETE FROM challenges');
  await db.execute('DELETE FROM demo_journals WHERE demo_id = 1');
  await db.execute('DELETE FROM feature_metrics_daily WHERE metric_date = CURDATE()');
  await db.execute("DELETE FROM notification WHERE type IN ('guestbook','challenge')");
  await db.execute('DELETE FROM user_collect WHERE user_id = 7 AND demo_id = 2');
  await db.execute('UPDATE music_demo SET collect_count = (SELECT COUNT(*) FROM user_collect WHERE demo_id = 2) WHERE demo_id = 2');
}

(async () => {
  await clean();
  demoToken = await login('demo');
  shanyeToken = await login('shanye');
  adminToken = await login('admin', (process.env.TEST_ADMIN_PASSWORD || ''));
  let versionId; let guestbookId; let challengeId;

  try {
    await run('版本记录：首版虚拟记录与默认 currentVersion', async () => {
      const r = await api('/demos/1/versions', { token: shanyeToken });
      assert(r.body?.code === 200, r.body?.message);
      assert(r.body.data.currentVersion === 1 && r.body.data.list[0].versionNo === 1 && r.body.data.list[0].virtual, '首版虚拟记录不正确');
    });

    await run('版本记录：作者可新增版本，当前版本更新且编辑次数不增加', async () => {
      const before = await api('/demos/1', { token: shanyeToken });
      const form = audioForm(); form.append('note', '重做混音');
      const r = await fetch(`${BASE}/demos/1/versions`, { method: 'POST', headers: { Authorization: `Bearer ${shanyeToken}` }, body: form });
      const body = await r.json();
      assert(body.code === 200, body.message);
      versionId = body.data.versionId;
      assert(body.data.versionNo === 2, '版本号不是 2');
      const after = await api('/demos/1', { token: shanyeToken });
      assert(after.body.data.editCount === before.body.data.editCount, '新增版本增加了编辑次数');
      const list = await api('/demos/1/versions', { token: shanyeToken });
      assert(list.body.data.currentVersion === 2 && list.body.data.list.some((v) => v.versionNo === 1 && v.virtual), '版本列表不完整');
      const detail = await api('/demos/1', { token: demoToken });
      assert(detail.body.data.audioUrl && detail.body.data.audioUrl.includes('/audio/'), '详情页未使用当前版本音频');
    });

    await run('版本记录：非作者不能新增版本', async () => {
      const form = audioForm();
      const r = await fetch(`${BASE}/demos/1/versions`, { method: 'POST', headers: { Authorization: `Bearer ${demoToken}` }, body: form });
      const body = await r.json();
      assert(body.code === 404 || body.code === 403, '非作者可以新增版本');
    });

    await run('版本记录：私密后非作者不可访问版本，作者可访问，恢复公开', async () => {
      await api('/demos/1/status', { method: 'PUT', token: shanyeToken, body: { isPublic: false } });
      const denied = await api('/demos/1/versions', { token: demoToken });
      const owner = await api('/demos/1/versions', { token: shanyeToken });
      assert(denied.body.code === 404 || denied.body.code === 403, '私密版本泄露给非作者');
      assert(owner.body.code === 200, '作者无法访问自己的版本');
      await api('/demos/1/status', { method: 'PUT', token: shanyeToken, body: { isPublic: true } });
    });

    await run('版本记录：可播放指定版本，删除后回退到首版', async () => {
      const play = await api('/demos/1/versions/2/play', { token: demoToken });
      assert(play.body?.code === 200 && play.body.data.audioUrl, '版本播放失败');
      const r = await api(`/demos/1/versions/${versionId}`, { method: 'DELETE', token: shanyeToken });
      assert(r.body?.code === 200, r.body?.message);
      const list = await api('/demos/1/versions', { token: shanyeToken });
      assert(list.body.data.currentVersion === 1 && list.body.data.list.length === 1 && list.body.data.list[0].virtual, '删除版本后未回退首版');
    });

    await run('留言板：发布、列表、@通知、自身拦截', async () => {
      const r = await api('/users/2/guestbook', { method: 'POST', token: demoToken, body: { content: '@shanye 喜欢你的作品' } });
      assert(r.body?.code === 200, r.body?.message);
      guestbookId = r.body.data.id;
      const list = await api('/users/2/guestbook', { token: demoToken });
      assert(list.body.data.total === 1 && list.body.data.list[0].content.includes('@shanye'), '留言列表异常');
      const self = await api('/users/7/guestbook', { method: 'POST', token: demoToken, body: { content: '自己留言' } });
      assert(self.body.code === 403, '允许给自己留言');
      const notif = await db.query("SELECT COUNT(*) AS total FROM notification WHERE user_id = 2 AND type = 'guestbook'");
      assert(Number(notif[0].total) === 1, '@ 未产生一次通知');
    });

    await run('留言板：关闭后停止接收，历史仍可见，重新开启', async () => {
      const off = await api('/users/2/guestbook/switch', { method: 'PUT', token: shanyeToken, body: { enabled: false } });
      assert(off.body?.code === 200, off.body?.message);
      const denied = await api('/users/2/guestbook', { method: 'POST', token: demoToken, body: { content: '关闭后留言' } });
      assert(denied.body.code === 403, '关闭后仍可留言');
      const list = await api('/users/2/guestbook', { token: demoToken });
      assert(list.body.data.total === 1 && list.body.data.enabled === false, '关闭后历史不可见');
      const on = await api('/users/2/guestbook/switch', { method: 'PUT', token: shanyeToken, body: { enabled: true } });
      assert(on.body?.code === 200, '重新开启失败');
    });

    await run('留言板：置顶一条并删除', async () => {
      const pin = await api('/users/2/guestbook/pin', { method: 'PUT', token: shanyeToken, body: { guestbookId, pinned: true } });
      assert(pin.body?.code === 200, pin.body?.message);
      const list = await api('/users/2/guestbook', { token: demoToken });
      assert(list.body.data.list[0].isPinned === true, '置顶未生效');
      const del = await api(`/guestbook/${guestbookId}`, { method: 'DELETE', token: demoToken });
      assert(del.body?.code === 200, del.body?.message);
    });

    await run('合集备注：未收藏不可写、收藏后可检索、取消收藏保留、重新收藏恢复、删除', async () => {
      const denied = await api('/collections/note', { method: 'PUT', token: demoToken, body: { demoId: 2, content: 'x' } });
      assert(denied.body.code === 400, '未收藏也能写备注');
      await api('/collects/2', { method: 'POST', token: demoToken });
      const saved = await api('/collections/note', { method: 'PUT', token: demoToken, body: { demoId: 2, content: '晚风适合夜里听' } });
      assert(saved.body?.code === 200, saved.body?.message);
      const search = await api('/collections/notes?keyword=夜里', { token: demoToken });
      assert(search.body.data.total === 1, '备注检索失败');
      await api('/collects/2', { method: 'POST', token: demoToken });
      const detached = await api('/collections/notes', { token: demoToken });
      assert(detached.body.data.list[0].detached === true && detached.body.data.list[0].collected === false, '取消收藏后备注未保留');
      await api('/collects/2', { method: 'POST', token: demoToken });
      const restored = await api('/collections/notes', { token: demoToken });
      assert(restored.body.data.list[0].collected === true, '重新收藏后备注未恢复');
      const del = await api('/collections/note/2', { method: 'DELETE', token: demoToken });
      assert(del.body?.code === 200, '删除备注失败');
    });

    await run('工具箱：额度、标签、BPM、歌词、反馈', async () => {
      const q = await api('/tools/quota', { token: demoToken });
      assert(q.body.data.tags === 10, '初始额度不正确');
      const tagForm = audioForm();
      const tags = await fetch(`${BASE}/tools/tags`, { method: 'POST', headers: { Authorization: `Bearer ${demoToken}` }, body: tagForm });
      const tagBody = await tags.json();
      assert(tagBody.code === 200 && tagBody.data.suggestions.length >= 3, '标签工具结果不正确');
      const bpmForm = audioForm();
      const bpm = await fetch(`${BASE}/tools/bpm`, { method: 'POST', headers: { Authorization: `Bearer ${demoToken}` }, body: bpmForm });
      const bpmBody = await bpm.json();
      assert(bpmBody.code === 200 && Number.isInteger(bpmBody.data.bpm), 'BPM 工具结果不正确');
      const lyrics = await api('/tools/lyrics', { method: 'POST', token: demoToken, body: { keywords: '夜路', mood: '孤独', theme: '城市' } });
      assert(lyrics.body.data.groups.length === 3 && lyrics.body.data.groups.every((g) => g.length === 4), '歌词结果不正确');
      const feedback = await api('/tools/feedback', { method: 'POST', token: demoToken, body: { tool: 'tags', useful: true } });
      assert(feedback.body?.code === 200, '反馈失败');
      const after = await api('/tools/quota', { token: demoToken });
      assert(after.body.data.tags === 9 && after.body.data.bpm === 9 && after.body.data.lyrics === 9, '额度未扣减');
    });

    await run('主题挑战：创建、列表、投稿、重复拦截、结束与精选', async () => {
      const start = new Date(Date.now() - 3600000).toISOString();
      const end = new Date(Date.now() + 86400000).toISOString();
      const created = await api('/manage-inner/challenges', { method: 'POST', token: adminToken, body: { title: 'v025测试活动', intro: '测试主题', tag: '民谣', startAt: start, endAt: end } });
      assert(created.body?.code === 200, created.body?.message);
      challengeId = created.body.data.id;
      const list = await api('/challenges', { token: demoToken });
      assert(list.body.data.current.id === challengeId, '进行中活动未出现在列表');
      const entry = await api(`/challenges/${challengeId}/entries`, { method: 'POST', token: shanyeToken, body: { demoId: 1 } });
      assert(entry.body?.code === 200, entry.body?.message);
      const dup = await api(`/challenges/${challengeId}/entries`, { method: 'POST', token: shanyeToken, body: { demoId: 1 } });
      assert(dup.body.code === 400, '重复投稿未拦截');
      const detail = await api(`/challenges/${challengeId}`, { token: demoToken });
      assert(detail.body.data.total === 1 && detail.body.data.challenge.entryCount === 1, '活动投稿数量不正确');
      const ended = await api(`/manage-inner/challenges/${challengeId}`, { method: 'PUT', token: adminToken, body: { status: 2, endAt: new Date(Date.now() - 1000).toISOString() } });
      assert(ended.body.data.status === 2, '活动结束失败');
      const featured = await api(`/manage-inner/challenges/${challengeId}/feature`, { method: 'PUT', token: adminToken, body: { demoId: 1, featured: true } });
      assert(featured.body?.code === 200 && featured.body.data.featured, '活动精选失败');
    });

    await run('标签聚合：作品/创作者分区与不足门槛回落', async () => {
      const demo = await api('/tags/民谣/aggregate?type=demo', { token: demoToken });
      assert(demo.body.data.eligible === true && demo.body.data.total >= 3, '标签作品聚合不达标');
      const creator = await api('/tags/民谣/aggregate?type=creator', { token: demoToken });
      assert(creator.body.data.eligible === true && creator.body.data.list.length >= 1, '标签创作者聚合异常');
      const low = await api(`/tags/${encodeURIComponent('不存在的标签xyz')}/aggregate?type=demo`, { token: demoToken });
      assert(low.body.data.eligible === false && low.body.data.redirect, '低于门槛未回落搜索');
    });

    await run('创作手记：保存、读取、私密隔离与删除', async () => {
      const saved = await api('/demos/1/journal', { method: 'PUT', token: shanyeToken, body: { content: '从地铁录音开始，保留了站台的环境声。', images: [] } });
      assert(saved.body?.code === 200, saved.body?.message);
      const read = await api('/demos/1/journal', { token: demoToken });
      assert(read.body.data.content.includes('地铁录音'), '手记读取失败');
      await api('/demos/1/status', { method: 'PUT', token: shanyeToken, body: { isPublic: false } });
      const denied = await api('/demos/1/journal', { token: demoToken });
      assert(denied.body.code === 404 || denied.body.code === 403, '私密作品手记泄露');
      await api('/demos/1/status', { method: 'PUT', token: shanyeToken, body: { isPublic: true } });
      const del = await api('/demos/1/journal', { method: 'DELETE', token: shanyeToken });
      assert(del.body?.code === 200, '删除手记失败');
    });

    await run('留言板第 21 页返回空列表', async () => {
      const r = await api('/users/2/guestbook?page=21', { token: demoToken });
      assert(r.body?.code === 200 && r.body.data.list.length === 0, '第 21 页未返回空列表');
    });

    await run('创作手记字数与配图上限校验', async () => {
      const tooLong = await api('/demos/1/journal', { method: 'PUT', token: shanyeToken, body: { content: '字'.repeat(3001), images: [] } });
      assert(tooLong.body.code === 400, '超长手记未被拦截');
      const tooMany = await api('/demos/1/journal', { method: 'PUT', token: shanyeToken, body: { content: '正常内容', images: ['/uploads/cover/a.png','/uploads/cover/b.png','/uploads/cover/c.png','/uploads/cover/d.png'] } });
      assert(tooMany.body.code === 400, '超过 3 张配图未被拦截');
    });

    await run('工具箱第 11 次调用被额度拦截', async () => {
      for (let i = 0; i < 9; i += 1) {
        const form = audioForm();
        const r = await fetch(`${BASE}/tools/tags`, { method: 'POST', headers: { Authorization: `Bearer ${demoToken}` }, body: form });
        assert((await r.json()).code === 200, `第 ${i + 2} 次标签调用失败`);
      }
      const form = audioForm();
      const r = await fetch(`${BASE}/tools/tags`, { method: 'POST', headers: { Authorization: `Bearer ${demoToken}` }, body: form });
      assert((await r.json()).code === 400, '第 11 次调用未拦截');
    });

    await run('预留表已创建且不参与业务', async () => {
      const rows = await db.query("SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name IN ('group_admins','user_levels','demo_like_logs','collab_drafts')");
      assert(rows.length === 4, '预留表不完整');
    });

    await run('功能开关与健康检查暴露状态', async () => {
      const health = await api('/health');
      assert(health.body.data.features?.TOOLBOX === true, '健康检查缺少功能开关');
      const site = await api('/site/status');
      assert(site.body.data.features?.VERSION_HISTORY === true, '站点状态缺少功能开关');
    });
  } finally {
    await clean();
    await db.pool.end();
  }
  console.log('--------------------------------');
  console.log(`总计 ${passed + failed}  通过 ${passed}  失败 ${failed}`);
  if (failures.length) { console.log(failures.join('\n')); process.exit(1); }
})().catch(async (e) => { console.error('v025-test 初始化失败：', e.message); try { await clean(); await db.pool.end(); } catch {} process.exit(1); });
