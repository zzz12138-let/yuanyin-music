#!/usr/bin/env node
/**
 * 播放量三层防刷专项测试（零依赖，不依赖数据库与 HTTP）。
 * 通过替换 Date.now 推进时间，验证 60 秒去重、单日 5 次上限、单 IP 200 次兜底。
 */
const assert = require('assert');

let now = Date.now();
Date.now = () => now;

const { shouldCount } = require('../src/utils/playGuard');
const { PLAY_ANTI_SPAM } = require('../src/utils/constants');

const results = [];
function test(name, fn) {
  try {
    fn();
    results.push({ ok: true, name });
  } catch (err) {
    results.push({ ok: false, name, message: err.message });
  }
}
function step(ms) {
  now += ms;
}

test('首次上报计数', () => {
  assert.strictEqual(shouldCount('u1', 1, '10.0.0.1'), true);
});

test('60 秒内重复上报不计数', () => {
  assert.strictEqual(shouldCount('u1', 1, '10.0.0.1'), false);
});

test('60 秒后可再次计数', () => {
  step(PLAY_ANTI_SPAM.DEDUP_SECONDS * 1000 + 1000);
  assert.strictEqual(shouldCount('u1', 1, '10.0.0.1'), true);
});

test('单日第 6 次上报被拦截', () => {
  step(PLAY_ANTI_SPAM.DEDUP_SECONDS * 1000 + 1000);
  assert.strictEqual(shouldCount('u1', 1, '10.0.0.1'), true);
  step(PLAY_ANTI_SPAM.DEDUP_SECONDS * 1000 + 1000);
  assert.strictEqual(shouldCount('u1', 1, '10.0.0.1'), true);
  step(PLAY_ANTI_SPAM.DEDUP_SECONDS * 1000 + 1000);
  assert.strictEqual(shouldCount('u1', 1, '10.0.0.1'), true);
  step(PLAY_ANTI_SPAM.DEDUP_SECONDS * 1000 + 1000);
  assert.strictEqual(shouldCount('u1', 1, '10.0.0.1'), false);
});

test('不同用户互不影响', () => {
  assert.strictEqual(shouldCount('u2', 1, '10.0.0.1'), true);
});

test('不同作品互不影响', () => {
  assert.strictEqual(shouldCount('u1', 2, '10.0.0.1'), true);
});

test(`单 IP 前 ${PLAY_ANTI_SPAM.IP_MAX} 次放行`, () => {
  for (let i = 0; i < PLAY_ANTI_SPAM.IP_MAX; i += 1) {
    assert.strictEqual(shouldCount(`ipu${i}`, 1000 + i, '10.0.0.9'), true);
  }
});

test(`单 IP 第 ${PLAY_ANTI_SPAM.IP_MAX + 1} 次被拦截`, () => {
  assert.strictEqual(shouldCount('ipu-over', 2000, '10.0.0.9'), false);
});

test('不同 IP 互不影响', () => {
  assert.strictEqual(shouldCount('ipu-other', 2001, '10.0.0.10'), true);
});

console.log('播放量三层防刷专项');
console.log('--------------------------------');
for (const item of results) {
  console.log(`${item.ok ? 'PASS' : 'FAIL'}  ${item.name}${item.message ? `：${item.message}` : ''}`);
}
const failed = results.filter((item) => !item.ok).length;
console.log('--------------------------------');
console.log(
  `总计 ${results.length}  通过 ${results.length - failed}  失败 ${failed}  ` +
    `(去重 ${PLAY_ANTI_SPAM.DEDUP_SECONDS}s / 日上限 ${PLAY_ANTI_SPAM.DAILY_MAX} / IP ${PLAY_ANTI_SPAM.IP_MAX}每${PLAY_ANTI_SPAM.IP_WINDOW_MS / 1000}s)`
);
process.exit(failed ? 1 : 0);
