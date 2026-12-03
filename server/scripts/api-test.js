#!/usr/bin/env node
/**
 * 源起音乐 v0.13 接口回归脚本（零依赖，Node >= 18）
 *
 * 用法：
 *   BASE_URL=http://127.0.0.1:3000/api node scripts/api-test.js
 *   BASE_URL=http://127.0.0.1:3000/api TEST_ADMIN_PASSWORD=Admin2026abc node scripts/api-test.js
 *
 * 说明：
 * - 只对本地/测试环境使用，会创建并清理测试数据（随机账号，不影响已有用户）。
 * - 需要 DEBUG=true（默认）以便从 /auth/sms/send 直接拿到模拟验证码。
 * - 上传用例使用 uploads/audio/demo-1.wav，可用 TEST_AUDIO 覆盖。
 */
const fs = require('fs');
const path = require('path');

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:3000/api').replace(/\/+$/, '');
const ORIGIN = BASE.replace(/\/api$/, '');
const AUDIO_FILE = process.env.TEST_AUDIO || path.join(__dirname, '..', 'uploads', 'audio', 'demo-1.wav');
const ADMIN_USERNAME = process.env.TEST_ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD || 'Admin2026abc';

const stamp = String(Date.now()).slice(-8);
const ACCOUNT = {
  phone: `139${stamp}`,
  username: `at_${stamp}`,
  password: 'Test123456',
  nickname: `at${stamp}`,
};

const ctx = {
  token: '',
  userId: 0,
  adminToken: '',
  demoId: 0,
  privateDemoId: 0,
  playlistId: 0,
};

const results = [];

/* ------------------------------ 基础工具 ------------------------------ */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// 服务端限制单用户 60 请求/分钟，这里主动降速，避免把限流误判为业务失败
const MIN_GAP_MS = Number(process.env.TEST_MIN_GAP_MS || 1000);
let lastRequestAt = 0;

async function api(pathname, options = {}, attempt = 0) {
  const { method = 'GET', body, token, form } = options;

  const gap = MIN_GAP_MS - (Date.now() - lastRequestAt);
  if (gap > 0) await sleep(gap);
  lastRequestAt = Date.now();

  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) {
    payload = form; // 交给 undici 自动生成 boundary
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}${pathname}`, { method, headers, body: payload });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { code: -1, message: `非 JSON 响应：${text.slice(0, 120)}` };
  }

  if (res.status === 429 && attempt < 4) {
    const matched = String((json && json.message) || '').match(/(\d+)\s*秒/);
    const waitSeconds = Math.min(matched ? Number(matched[1]) : 5, 65);
    await sleep(waitSeconds * 1000 + 300);
    return api(pathname, options, attempt + 1);
  }

  return { status: res.status, body: json };
}

function expect(cond, message) {
  if (!cond) throw new Error(message);
}

function expectCode(res, code, label) {
  const actual = res.body && res.body.code;
  if (actual !== code) {
    throw new Error(
      `${label}：期望 code=${code}，实际 HTTP ${res.status} / code=${actual} / ${(res.body && res.body.message) || '无消息'}`
    );
  }
}

function demoForm(fields) {
  const form = new FormData();
  const buf = fs.readFileSync(AUDIO_FILE);
  form.append('audio', new Blob([buf], { type: 'audio/wav' }), 'test.wav');
  for (const [key, value] of Object.entries(fields)) {
    form.append(key, Array.isArray(value) ? JSON.stringify(value) : String(value));
  }
  return form;
}

async function run(name, fn) {
  try {
    const outcome = await fn();
    if (outcome === 'skip') {
      results.push({ name, ok: true, skipped: true });
      console.log(`SKIP  ${name}`);
      return;
    }
    results.push({ name, ok: true });
    console.log(`PASS  ${name}`);
  } catch (err) {
    results.push({ name, ok: false, error: err.message });
    console.log(`FAIL  ${name}`);
    console.log(`      ${err.message}`);
  }
}

/* ------------------------------ 0. 环境与登录 ------------------------------ */
async function bootstrap() {
  const health = await api('/health');
  expectCode(health, 200, '健康检查失败，服务未启动或数据库不可用');

  const sms = await api('/auth/sms/send', { method: 'POST', body: { phone: ACCOUNT.phone } });
  expectCode(sms, 200, '发送验证码失败');
  const code = sms.body.data && sms.body.data.code;
  expect(code, '未从响应中拿到模拟验证码（需要 DEBUG=true）');

  const reg = await api('/auth/register', {
    method: 'POST',
    body: { phone: ACCOUNT.phone, code, username: ACCOUNT.username, password: ACCOUNT.password, nickname: ACCOUNT.nickname },
  });
  expectCode(reg, 200, '注册测试账号失败');
  ctx.token = reg.body.data.token;
  ctx.userId = reg.body.data.user.userId;
  expect(ctx.token && ctx.userId, '注册响应缺少 token 或 userId');

  const adminLogin = await api('/auth/login', {
    method: 'POST',
    body: { loginType: 'username_password', username: ADMIN_USERNAME, password: ADMIN_PASSWORD },
  });
  if (adminLogin.body && adminLogin.body.code === 200) {
    ctx.adminToken = adminLogin.body.data.token;
  } else {
    console.log(`WARN  管理员登录失败，管理端用例将跳过：${adminLogin.body && adminLogin.body.message}`);
  }
}

/* ------------------------------ 1. 账号体系 ------------------------------ */
async function accountTests() {
  await run('用户名+密码登录返回 token', async () => {
    const res = await api('/auth/login', {
      method: 'POST',
      body: { loginType: 'username_password', username: ACCOUNT.username, password: ACCOUNT.password },
    });
    expectCode(res, 200, '登录失败');
    expect(res.body.data.token, '未返回 token');
    expect(res.body.data.user.userId === ctx.userId, 'userId 不一致');
  });

  await run('验证码 60 秒发送冷却生效', async () => {
    // 先发一次建立冷却（bootstrap 可能已发过，400/429 也可接受），再立即发第二次
    await api('/auth/sms/send', { method: 'POST', body: { phone: ACCOUNT.phone } });
    const sms = await api('/auth/sms/send', { method: 'POST', body: { phone: ACCOUNT.phone } });
    // 400 = 单号冷却；429 = 全局频率限制，两者都算正确拦截
    expect([400, 429].includes(sms.body.code), `冷却失效：code=${sms.body.code}，${sms.body.message}`);
  });

  await run('GET /user/me 返回当前用户', async () => {
    const res = await api('/user/me', { token: ctx.token });
    expectCode(res, 200, '获取当前用户失败');
    expect(res.body.data.username === ACCOUNT.username, '用户名不匹配');
  });

  await run('未登录访问 /user/me 返回 401', async () => {
    const res = await api('/user/me');
    expect(res.status === 401 || (res.body && res.body.code === 401), `未拦截未登录请求：HTTP ${res.status}`);
  });

  await run('公开主页不泄露手机号与密码', async () => {
    const res = await api(`/users/${ctx.userId}`, { token: ctx.token });
    expectCode(res, 200, '获取公开主页失败');
    expect(!res.body.data.phone, '泄露了手机号');
    expect(!res.body.data.password, '泄露了密码');
  });

  await run('原密码错误时拒绝改密', async () => {
    const res = await api('/user/password', {
      method: 'PUT',
      token: ctx.token,
      body: { oldPassword: 'WrongPass123', newPassword: 'NewPass123456' },
    });
    expect(res.body.code >= 400 && res.body.code < 500, `错误原密码未被拦截：code=${res.body.code}`);
  });
}

/* ------------------------------ 2. 作品模块 ------------------------------ */
async function demoTests() {
  await run('公开作品列表返回分页结构', async () => {
    const res = await api('/demos?page=1&pageSize=10', { token: ctx.token });
    expectCode(res, 200, '列表失败');
    expect(Array.isArray(res.body.data.list), 'list 不是数组');
    expect(typeof res.body.data.total === 'number', 'total 不是数字');
  });

  await run('按分类筛选作品', async () => {
    const res = await api('/demos?category=2&page=1&pageSize=10', { token: ctx.token });
    expectCode(res, 200, '分类筛选失败');
  });

  await run('按关键词搜索作品', async () => {
    const res = await api('/demos?keyword=测试', { token: ctx.token });
    expectCode(res, 200, '搜索失败');
  });

  await run('multipart 上传发布作品', async () => {
    const res = await api('/demos', {
      method: 'POST',
      token: ctx.token,
      form: demoForm({
        title: '自动化测试作品',
        description: '接口回归脚本创建',
        category: 2,
        tags: ['测试', '自动化'],
        isPublic: 1,
        allowDownload: 0,
      }),
    });
    expectCode(res, 200, '发布失败');
    ctx.demoId = res.body.data.demoId;
    expect(ctx.demoId, '未返回 demoId');
  });

  await run('作品详情返回作者与所有权', async () => {
    const res = await api(`/demos/${ctx.demoId}`, { token: ctx.token });
    expectCode(res, 200, '详情失败');
    expect(res.body.data.title === '自动化测试作品', '标题不匹配');
    expect(res.body.data.author && res.body.data.author.userId === ctx.userId, '缺少 author 或作者不匹配');
    expect(res.body.data.isOwner === true, 'isOwner 应为 true');
  });

  await run('首次播放使 playCount +1', async () => {
    const before = (await api(`/demos/${ctx.demoId}`, { token: ctx.token })).body.data.playCount;
    const res = await api(`/demos/${ctx.demoId}/play`, { method: 'POST', token: ctx.token });
    expectCode(res, 200, '播放上报失败');
    expect(res.body.data.playCount === before + 1, `播放量未 +1：${before} -> ${res.body.data.playCount}`);
  });

  await run('60 秒内重复播放不重复计数', async () => {
    const before = (await api(`/demos/${ctx.demoId}`, { token: ctx.token })).body.data.playCount;
    const res = await api(`/demos/${ctx.demoId}/play`, { method: 'POST', token: ctx.token });
    expectCode(res, 200, '播放上报失败');
    expect(res.body.data.playCount === before, `去重失效：${before} -> ${res.body.data.playCount}`);
  });

  await run('编辑作品使 editCount +1', async () => {
    const before = (await api(`/demos/${ctx.demoId}`, { token: ctx.token })).body.data.editCount;
    const res = await api(`/demos/${ctx.demoId}`, {
      method: 'PUT',
      token: ctx.token,
      form: demoForm({ title: '自动化测试作品-已修改', description: '第一次修改' }),
    });
    expectCode(res, 200, '编辑失败');
    expect(res.body.data.demo.editCount === before + 1, `editCount 未 +1：${before} -> ${res.body.data.demo.editCount}`);
  });

  await run('第 4 次内容修改被拦截', async () => {
    for (let i = 2; i <= 3; i += 1) {
      const res = await api(`/demos/${ctx.demoId}`, {
        method: 'PUT',
        token: ctx.token,
        form: demoForm({ title: `自动化测试作品-第${i}次`, description: `第 ${i} 次修改` }),
      });
      expectCode(res, 200, `第 ${i} 次修改应成功`);
    }
    const res = await api(`/demos/${ctx.demoId}`, {
      method: 'PUT',
      token: ctx.token,
      form: demoForm({ title: '自动化测试作品-第4次' }),
    });
    expect(res.body.code === 400, `第 4 次修改未被拦截：code=${res.body.code}`);
  });

  await run('删除后进入回收站且公开列表不可见', async () => {
    const del = await api(`/demos/${ctx.demoId}`, { method: 'DELETE', token: ctx.token });
    expectCode(del, 200, '删除失败');

    const list = await api('/demos?page=1&pageSize=50', { token: ctx.token });
    expectCode(list, 200, '公开列表失败');
    const exists = list.body.data.list.some((item) => item.demoId === ctx.demoId);
    expect(!exists, '删除后作品仍出现在公开列表');
  });

  await run('回收站展示已删除作品', async () => {
    const res = await api('/demos/recycle/list', { token: ctx.token });
    expectCode(res, 200, '回收站失败');
    const exists = res.body.data.list.some((item) => item.demoId === ctx.demoId);
    expect(exists, '回收站中找不到已删除作品');
  });

  await run('从回收站恢复作品', async () => {
    const res = await api(`/demos/${ctx.demoId}/restore`, { method: 'POST', token: ctx.token });
    expectCode(res, 200, '恢复失败');
    const detail = await api(`/demos/${ctx.demoId}`, { token: ctx.token });
    expect(detail.body.data.isDeleted === false, 'isDeleted 仍为 true');
  });

  await run('普通用户无法访问他人私密作品', async () => {
    if (!ctx.adminToken) return 'skip'; // 跳过
    const created = await api('/demos', {
      method: 'POST',
      token: ctx.adminToken,
      form: demoForm({ title: '管理员私密作品', category: 1, isPublic: 0 }),
    });
    expectCode(created, 200, '管理员创建私密作品失败');
    ctx.privateDemoId = created.body.data.demoId;

    const res = await api(`/demos/${ctx.privateDemoId}`, { token: ctx.token });
    expect(res.body.code === 404 || res.body.code === 403, `越权未被拦截：code=${res.body.code}`);
  });
}

/* ------------------------------ 3. 收藏与歌单 ------------------------------ */
async function collectPlaylistTests() {
  await run('收藏作品（toggle 开启）', async () => {
    const res = await api(`/collects/${ctx.demoId}`, { method: 'POST', token: ctx.token });
    expectCode(res, 200, '收藏失败');
    expect(res.body.data.collected === true, 'collected 应为 true');
  });

  await run('我的收藏包含该作品', async () => {
    const res = await api('/collects', { token: ctx.token });
    expectCode(res, 200, '收藏列表失败');
    const exists = res.body.data.list.some((item) => item.demoId === ctx.demoId);
    expect(exists, '收藏列表中找不到作品');
  });

  await run('歌单默认私密', async () => {
    const res = await api('/playlists', {
      method: 'POST',
      token: ctx.token,
      body: { title: '测试歌单', description: '自动化测试创建' },
    });
    expectCode(res, 200, '创建歌单失败');
    ctx.playlistId = res.body.data.playlistId;
    expect(ctx.playlistId, '未返回 playlistId');
    expect(res.body.data.isPublic === false, '歌单默认不是私密');
  });

  await run('歌单添加作品', async () => {
    const res = await api(`/playlists/${ctx.playlistId}/items`, {
      method: 'POST',
      token: ctx.token,
      body: { demoId: ctx.demoId },
    });
    expectCode(res, 200, '添加失败');
    expect(res.body.data.added === true, 'added 应为 true');
  });

  await run('歌单详情返回曲目', async () => {
    const res = await api(`/playlists/${ctx.playlistId}`, { token: ctx.token });
    expectCode(res, 200, '歌单详情失败');
    expect(Array.isArray(res.body.data.items) && res.body.data.items.length > 0, 'items 为空');
  });

  await run('删除歌单后不在我的歌单列表', async () => {
    const del = await api(`/playlists/${ctx.playlistId}`, { method: 'DELETE', token: ctx.token });
    expectCode(del, 200, '删除歌单失败');
    const list = await api('/playlists?scope=mine', { token: ctx.token });
    expectCode(list, 200, '我的歌单列表失败');
    const exists = list.body.data.list.some((item) => item.playlistId === ctx.playlistId);
    expect(!exists, '删除后歌单仍在正常列表');
  });

  await run('歌单恢复', async () => {
    const res = await api(`/playlists/${ctx.playlistId}/restore`, { method: 'POST', token: ctx.token });
    expectCode(res, 200, '歌单恢复失败');
  });

  await run('作品删除后收藏项标记为不可用', async () => {
    const created = await api('/demos', {
      method: 'POST',
      token: ctx.token,
      form: demoForm({ title: '失效标记测试', category: 1, isPublic: 1 }),
    });
    expectCode(created, 200, '创建失败');
    const id = created.body.data.demoId;

    await api(`/collects/${id}`, { method: 'POST', token: ctx.token });
    const del = await api(`/demos/${id}`, { method: 'DELETE', token: ctx.token });
    expectCode(del, 200, '删除失败');

    const list = await api('/collects', { token: ctx.token });
    const item = list.body.data.list.find((row) => row.demoId === id);
    expect(item, '收藏列表中找不到该作品');
    expect(item.isAvailable === false, 'isAvailable 应为 false');

    await api(`/demos/${id}/permanent`, { method: 'DELETE', token: ctx.token });
  });
}

/* ------------------------------ 4. 权限与后台 ------------------------------ */
async function securityTests() {
  await run('普通用户访问后台返回 403', async () => {
    const res = await api('/manage-inner/users', { token: ctx.token });
    expect(res.body.code === 403, `未被拦截：code=${res.body.code}`);
  });

  await run('管理员可访问用户管理', async () => {
    if (!ctx.adminToken) return 'skip';
    const res = await api('/manage-inner/users', { token: ctx.adminToken });
    expectCode(res, 200, '管理员访问后台失败');
  });

  await run('禁言账号无法发布作品', async () => {
    if (!ctx.adminToken) return 'skip';
    const mute = await api(`/manage-inner/users/${ctx.userId}/status`, {
      method: 'PUT',
      token: ctx.adminToken,
      body: { status: 1 },
    });
    expectCode(mute, 200, '设置禁言失败');
    try {
      const res = await api('/demos', {
        method: 'POST',
        token: ctx.token,
        form: demoForm({ title: '禁言测试作品', category: 1 }),
      });
      expect(res.body.code === 403, `禁言账号仍可发布：code=${res.body.code}`);
    } finally {
      await api(`/manage-inner/users/${ctx.userId}/status`, {
        method: 'PUT',
        token: ctx.adminToken,
        body: { status: 0 },
      });
    }
  });
}

/* ------------------------------ 5. 媒体防盗链 ------------------------------ */
async function mediaTests() {
  let audioUrl = '';

  await run('作品详情下发签名媒体地址', async () => {
    const res = await api(`/demos/${ctx.demoId}`, { token: ctx.token });
    expectCode(res, 200, '详情失败');
    audioUrl = res.body.data.audioUrl;
    expect(typeof audioUrl === 'string' && audioUrl.startsWith('/api/media/'), `未签名：${audioUrl}`);
    expect(/[?&]sig=[0-9a-f]+/.test(audioUrl), '缺少 sig 参数');
  });

  await run('有效签名可读取音频', async () => {
    expect(audioUrl, '前置用例未取得 audioUrl');
    const res = await fetch(`${ORIGIN}${audioUrl}`);
    expect(res.status === 200, `期望 200，实际 ${res.status}`);
  });

  await run('缺少签名被拒绝', async () => {
    const bare = audioUrl.split('?')[0];
    const res = await fetch(`${ORIGIN}${bare}`);
    expect(res.status === 403, `期望 403，实际 ${res.status}`);
  });

  await run('篡改签名被拒绝', async () => {
    const tampered = audioUrl.replace(/sig=([0-9a-f])/i, (_m, c) => `sig=${c.toLowerCase() === 'a' ? 'b' : 'a'}`);
    expect(tampered !== audioUrl, '未能构造篡改签名');
    const res = await fetch(`${ORIGIN}${tampered}`);
    expect(res.status === 403, `期望 403，实际 ${res.status}`);
  });

  await run('伪造过期时间被拒绝', async () => {
    const bare = audioUrl.split('?')[0];
    const sig = (audioUrl.match(/[?&]sig=([0-9a-f]+)/) || [])[1];
    const res = await fetch(`${ORIGIN}${bare}?exp=1&sig=${sig}`);
    expect(res.status === 403, `期望 403，实际 ${res.status}`);
  });
}

/* ------------------------------ 6. 昵称冷却 ------------------------------ */
async function nicknameTests() {
  const nextNickname = `at${stamp}x`;

  await run('提交未变化的昵称不消耗冷却', async () => {
    const me = await api('/user/me', { token: ctx.token });
    expectCode(me, 200, '获取资料失败');
    const res = await api('/user/nickname', {
      method: 'PUT',
      token: ctx.token,
      body: { nickname: me.body.data.nickname },
    });
    expectCode(res, 200, '提交相同昵称失败');
  });

  await run('首次修改昵称成功', async () => {
    const res = await api('/user/nickname', {
      method: 'PUT',
      token: ctx.token,
      body: { nickname: nextNickname },
    });
    expectCode(res, 200, '修改昵称失败');
    expect(res.body.data.nickname === nextNickname, '昵称未更新');
  });

  await run('30 天内再次修改昵称被拒绝', async () => {
    const res = await api('/user/nickname', {
      method: 'PUT',
      token: ctx.token,
      body: { nickname: `at${stamp}y` },
    });
    expect(res.body.code === 400, `未拦截：code=${res.body.code}`);
  });
}

/* ------------------------------ 7. 封禁即时生效 ------------------------------ */
async function banTests() {
  await run('封禁后旧 token 立即失效，解封后恢复', async () => {
    if (!ctx.adminToken) return 'skip';
    const ban = await api(`/manage-inner/users/${ctx.userId}/status`, {
      method: 'PUT',
      token: ctx.adminToken,
      body: { status: 2 },
    });
    expectCode(ban, 200, '封禁失败');
    try {
      const res = await api('/user/me', { token: ctx.token });
      expect(res.body.code === 403, `封禁未即时生效：code=${res.body.code}`);
    } finally {
      const unban = await api(`/manage-inner/users/${ctx.userId}/status`, {
        method: 'PUT',
        token: ctx.adminToken,
        body: { status: 0 },
      });
      expectCode(unban, 200, '解封失败');
    }
    const after = await api('/user/me', { token: ctx.token });
    expectCode(after, 200, '解封后仍无法访问');
  });
}

/* ------------------------------ 8. 注销冷静期 ------------------------------ */
async function deactivateTests() {
  await run('未确认时拒绝注销申请', async () => {
    const res = await api('/user/deactivate', { method: 'POST', token: ctx.token, body: {} });
    expect(res.body.code === 400, `未拦截：code=${res.body.code}`);
  });

  await run('提交注销申请进入冷静期', async () => {
    const res = await api('/user/deactivate', {
      method: 'POST',
      token: ctx.token,
      body: { confirm: true },
    });
    expectCode(res, 200, '申请注销失败');
    expect(res.body.data.deleteStatus === 1, 'deleteStatus 应为 1');
    expect(res.body.data.deactivate && res.body.data.deactivate.pending === true, '未返回冷静期信息');
  });

  await run('冷静期内发布被拒绝', async () => {
    const res = await api('/demos', {
      method: 'POST',
      token: ctx.token,
      form: demoForm({ title: '冷静期发布测试', category: 1 }),
    });
    expect(res.body.code === 403, `未拦截：code=${res.body.code}`);
  });

  await run('冷静期内重复申请被拒绝', async () => {
    const res = await api('/user/deactivate', {
      method: 'POST',
      token: ctx.token,
      body: { confirm: true },
    });
    expect(res.body.code === 400, `未拦截：code=${res.body.code}`);
  });

  await run('注销期间登录自动撤销申请', async () => {
    const res = await api('/auth/login', {
      method: 'POST',
      body: { loginType: 'username_password', username: ACCOUNT.username, password: ACCOUNT.password },
    });
    expectCode(res, 200, '登录失败');
    ctx.token = res.body.data.token;
    expect(res.body.data.user.deleteStatus === 0, 'deleteStatus 未恢复为 0');
  });

  await run('非冷静期撤销注销返回 400', async () => {
    const res = await api('/user/deactivate/cancel', { method: 'POST', token: ctx.token });
    expect(res.body.code === 400, `未拦截：code=${res.body.code}`);
  });
}

/* ------------------------------ 9. 举报 ------------------------------ */
async function reportTests() {
  let publicDemoId = 0;

  await run('管理员创建公开作品作为举报对象', async () => {
    if (!ctx.adminToken) return 'skip';
    const res = await api('/demos', {
      method: 'POST',
      token: ctx.adminToken,
      form: demoForm({ title: '举报用例作品', category: 1, isPublic: 1 }),
    });
    expectCode(res, 200, '创建失败');
    publicDemoId = res.body.data.demoId;
  });

  await run('举报他人作品成功', async () => {
    if (!publicDemoId) return 'skip';
    const res = await api('/reports', {
      method: 'POST',
      token: ctx.token,
      body: { targetType: 1, targetId: publicDemoId, reason: '违规内容', description: '自动化测试举报' },
    });
    expectCode(res, 200, '举报失败');
  });

  await run('重复举报被拒绝', async () => {
    if (!publicDemoId) return 'skip';
    const res = await api('/reports', {
      method: 'POST',
      token: ctx.token,
      body: { targetType: 1, targetId: publicDemoId, reason: '违规内容' },
    });
    expect(res.body.code === 400, `未拦截：code=${res.body.code}`);
  });

  await run('举报自己的作品被拒绝', async () => {
    const res = await api('/reports', {
      method: 'POST',
      token: ctx.token,
      body: { targetType: 1, targetId: ctx.demoId, reason: '违规内容' },
    });
    expect(res.body.code === 400, `未拦截：code=${res.body.code}`);
  });

  await run('非法举报理由被拒绝', async () => {
    if (!publicDemoId) return 'skip';
    const res = await api('/reports', {
      method: 'POST',
      token: ctx.token,
      body: { targetType: 1, targetId: publicDemoId, reason: '随手写的理由' },
    });
    expect(res.body.code === 400, `未拦截：code=${res.body.code}`);
  });

  await run('管理员可查看举报列表', async () => {
    if (!ctx.adminToken) return 'skip';
    const res = await api('/manage-inner/reports', { token: ctx.adminToken });
    expectCode(res, 200, '查看失败');
    expect(res.body.data.total >= 1, '举报列表为空');
  });

  if (publicDemoId && ctx.adminToken) {
    await api(`/demos/${publicDemoId}`, { method: 'DELETE', token: ctx.adminToken });
    await api(`/manage-inner/demos/${publicDemoId}/purge`, { method: 'DELETE', token: ctx.adminToken });
  }
}

/* ------------------------------ 10. 永久删除 ------------------------------ */
async function purgeTests() {
  let id = 0;

  await run('创建并软删除用于永久删除的作品', async () => {
    const created = await api('/demos', {
      method: 'POST',
      token: ctx.token,
      form: demoForm({ title: '永久删除测试', category: 1, isPublic: 1 }),
    });
    expectCode(created, 200, '创建失败');
    id = created.body.data.demoId;
    const del = await api(`/demos/${id}`, { method: 'DELETE', token: ctx.token });
    expectCode(del, 200, '软删除失败');
  });

  await run('永久删除后不再出现在回收站', async () => {
    const res = await api(`/demos/${id}/permanent`, { method: 'DELETE', token: ctx.token });
    expectCode(res, 200, '永久删除失败');
    const list = await api('/demos/recycle/list', { token: ctx.token });
    expect(!list.body.data.list.some((item) => item.demoId === id), '仍出现在回收站');
  });

  await run('永久删除后详情返回 404', async () => {
    const res = await api(`/demos/${id}`, { token: ctx.token });
    expect(res.body.code === 404, `期望 404，实际 ${res.body.code}`);
  });
}

/* ------------------------------ 11. 密码强度 ------------------------------ */
async function passwordTests() {
  await run('修改密码时拒绝弱密码', async () => {
    const res = await api('/user/password', {
      method: 'PUT',
      token: ctx.token,
      body: { oldPassword: ACCOUNT.password, newPassword: '123456' },
    });
    expect(res.body.code === 400, `弱密码未被拦截：code=${res.body.code}`);
  });
}

/* ------------------------------ 12. 歌单排序 ------------------------------ */
async function reorderTests() {
  let playlistId = 0;
  let demoA = 0;
  let demoB = 0;

  await run('准备排序用歌单与两首作品', async () => {
    const created = await api('/playlists', {
      method: 'POST',
      token: ctx.token,
      body: { title: '排序测试歌单' },
    });
    expectCode(created, 200, '创建歌单失败');
    playlistId = created.body.data.playlistId;

    const a = await api('/demos', {
      method: 'POST',
      token: ctx.token,
      form: demoForm({ title: '排序A', category: 1, isPublic: 0 }),
    });
    expectCode(a, 200, '创建排序A失败');
    demoA = a.body.data.demoId;

    const b = await api('/demos', {
      method: 'POST',
      token: ctx.token,
      form: demoForm({ title: '排序B', category: 1, isPublic: 0 }),
    });
    expectCode(b, 200, '创建排序B失败');
    demoB = b.body.data.demoId;

    for (const demoId of [demoA, demoB]) {
      const added = await api(`/playlists/${playlistId}/items`, {
        method: 'POST',
        token: ctx.token,
        body: { demoId },
      });
      expectCode(added, 200, `加入作品 ${demoId} 失败`);
    }
  });

  await run('歌单排序按提交顺序生效', async () => {
    const res = await api(`/playlists/${playlistId}/reorder`, {
      method: 'PUT',
      token: ctx.token,
      body: { demoIds: [demoB, demoA] },
    });
    expectCode(res, 200, '排序保存失败');

    const detail = await api(`/playlists/${playlistId}`, { token: ctx.token });
    expectCode(detail, 200, '歌单详情失败');
    const ids = detail.body.data.items.map((item) => item.demoId);
    expect(ids[0] === demoB && ids[1] === demoA, `排序未生效：${ids.join(',')}`);
  });

  await run('排序列表与歌单内容不一致时被拒绝', async () => {
    const res = await api(`/playlists/${playlistId}/reorder`, {
      method: 'PUT',
      token: ctx.token,
      body: { demoIds: [demoA, demoB, 999999] },
    });
    expect(res.body.code === 400, `未拦截：code=${res.body.code}`);
  });

  for (const demoId of [demoA, demoB]) {
    if (!demoId) continue;
    await api(`/demos/${demoId}`, { method: 'DELETE', token: ctx.token });
    await api(`/demos/${demoId}/permanent`, { method: 'DELETE', token: ctx.token });
  }
  if (playlistId) await api(`/playlists/${playlistId}`, { method: 'DELETE', token: ctx.token });
}

/* ------------------------------ 13. 管理员下架 ------------------------------ */
async function adminUnpublishTests() {
  await run('管理员下架后公开列表不可见', async () => {
    if (!ctx.adminToken) return 'skip';
    const off = await api(`/manage-inner/demos/${ctx.demoId}/public`, {
      method: 'PUT',
      token: ctx.adminToken,
      body: { isPublic: 0 },
    });
    expectCode(off, 200, '下架失败');
    try {
      const list = await api('/demos?page=1&pageSize=50', { token: ctx.token });
      expectCode(list, 200, '公开列表失败');
      expect(!list.body.data.list.some((item) => item.demoId === ctx.demoId), '下架后仍在公开列表');
    } finally {
      await api(`/manage-inner/demos/${ctx.demoId}/public`, {
        method: 'PUT',
        token: ctx.adminToken,
        body: { isPublic: 1 },
      });
    }
  });
}

/* ------------------------------ 14. 数据一致性（直连库校验） ------------------------------ */
async function dbConnection() {
  require('dotenv').config();
  const mysql = require('mysql2/promise');
  return mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'yuanyin_music',
  });
}

async function dataConsistencyTests() {
  await run('标签全局唯一（同名标签仅一条记录）', async () => {
    const tag = `u${stamp}`; // 标签上限 10 字符
    for (const title of ['标签测试一', '标签测试二']) {
      const res = await api('/demos', {
        method: 'POST',
        token: ctx.token,
        form: demoForm({ title, category: 1, isPublic: 1, tags: [tag] }),
      });
      expectCode(res, 200, `创建 ${title} 失败`);
      const id = res.body.data.demoId;
      await api(`/demos/${id}`, { method: 'DELETE', token: ctx.token });
      await api(`/demos/${id}/permanent`, { method: 'DELETE', token: ctx.token });
    }

    const conn = await dbConnection();
    try {
      const [rows] = await conn.execute('SELECT COUNT(*) AS c FROM `tag` WHERE tag_name = ?', [tag]);
      expect(Number(rows[0].c) === 1, `同名标签存在 ${rows[0].c} 条记录`);
    } finally {
      await conn.end();
    }
  });

  await run('注销账号后作品署名替换为「已注销用户」', async () => {
    const created = await api('/demos', {
      method: 'POST',
      token: ctx.token,
      form: demoForm({ title: '注销署名测试', category: 1, isPublic: 1 }),
    });
    expectCode(created, 200, '创建失败');
    const id = created.body.data.demoId;

    const conn = await dbConnection();
    try {
      await conn.execute('UPDATE `user` SET delete_status = 2, delete_time = NOW() WHERE user_id = ?', [ctx.userId]);
      const detail = await api(`/demos/${id}`, { token: ctx.adminToken });
      expectCode(detail, 200, '管理员读取作品失败');
      expect(detail.body.data.author && detail.body.data.author.nickname === '已注销用户', '署名未替换');
      expect(detail.body.data.title === '注销署名测试', '作品内容被清除');
    } finally {
      await conn.execute('UPDATE `user` SET delete_status = 0, delete_time = NULL WHERE user_id = ?', [ctx.userId]);
      await conn.end();
    }

    await api(`/demos/${id}`, { method: 'DELETE', token: ctx.token });
    await api(`/demos/${id}/permanent`, { method: 'DELETE', token: ctx.token });
  });
}

/* ------------------------------ 15. 安全专项 ------------------------------ */
async function securityAudit() {
  // 用一个从未请求过验证码的手机号，避免 60 秒冷却和限流导致假通过
  const probePhone = `137${String(Date.now()).slice(-8)}`;
  const res = await api('/auth/sms/send', { method: 'POST', body: { phone: probePhone } });
  const code = res.body && res.body.code;
  if (code === 429) {
    console.log('SKIP  安全专项：请求被限流，未能验证验证码泄露');
    return;
  }
  const leaked = code === 200 && Boolean(res.body.data && res.body.data.code);
  if (leaked) {
    console.log('RISK  /auth/sms/send 明文返回验证码，配合 loginType=sms 可接管任意已知手机号的账号');
  } else {
    console.log('PASS  验证码接口未泄露可用验证码');
  }
}

/* ------------------------------ 清理 ------------------------------ */
async function cleanup() {
  const purge = async (id, token) => {
    if (!id || !token) return;
    await api(`/demos/${id}`, { method: 'DELETE', token });
    await api(`/demos/${id}/permanent`, { method: 'DELETE', token });
  };
  await purge(ctx.demoId, ctx.token);
  await purge(ctx.privateDemoId, ctx.adminToken);
  if (ctx.playlistId && ctx.token) {
    await api(`/playlists/${ctx.playlistId}`, { method: 'DELETE', token: ctx.token });
  }
}

/* ------------------------------ 主流程 ------------------------------ */
async function main() {
  console.log(`源起音乐 v0.13 接口回归`);
  console.log(`目标：${BASE}`);
  console.log(`测试账号：${ACCOUNT.username} / ${ACCOUNT.phone}`);
  console.log('');

  if (!fs.existsSync(AUDIO_FILE)) {
    console.error(`缺少测试音频：${AUDIO_FILE}\n先执行 node scripts/gen-fixtures.js`);
    process.exit(1);
  }

  try {
    await bootstrap();
  } catch (err) {
    console.error(`初始化失败：${err.message}`);
    process.exit(1);
  }

  console.log('\n--- 1. 账号体系 ---');
  await accountTests();
  console.log('\n--- 2. 作品模块 ---');
  await demoTests();
  console.log('\n--- 3. 收藏与歌单 ---');
  await collectPlaylistTests();
  console.log('\n--- 4. 权限与后台 ---');
  await securityTests();
  console.log('\n--- 5. 媒体防盗链 ---');
  await mediaTests();
  console.log('\n--- 6. 昵称冷却 ---');
  await nicknameTests();
  console.log('\n--- 7. 封禁即时生效 ---');
  await banTests();
  console.log('\n--- 8. 注销冷静期 ---');
  await deactivateTests();
  console.log('\n--- 9. 举报 ---');
  await reportTests();
  console.log('\n--- 10. 永久删除 ---');
  await purgeTests();
  console.log('\n--- 11. 密码强度 ---');
  await passwordTests();
  console.log('\n--- 12. 歌单排序 ---');
  await reorderTests();
  console.log('\n--- 13. 管理员下架 ---');
  await adminUnpublishTests();
  console.log('\n--- 14. 数据一致性 ---');
  await dataConsistencyTests();
  console.log('\n--- 15. 安全专项 ---');
  await securityAudit();

  await cleanup();

  const passed = results.filter((r) => r.ok && !r.skipped).length;
  const skipped = results.filter((r) => r.skipped).length;
  const failed = results.filter((r) => !r.ok).length;
  console.log('\n================================');
  console.log(`总计 ${results.length}  通过 ${passed}  跳过 ${skipped}  失败 ${failed}`);
  if (failed) {
    console.log('\n失败明细：');
    for (const r of results.filter((item) => !item.ok)) console.log(`- ${r.name}\n  ${r.error}`);
  }
  console.log('================================\n');
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error('脚本异常：', err);
  process.exit(1);
});
