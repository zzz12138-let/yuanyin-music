/**
 * 通用参数校验与归一化。
 * 所有校验失败统一抛 400，禁止把原生异常抛给前端。
 */
const { USER, DEMO, PLAYLIST } = require('./constants');
const { badRequest } = require('./http');
const { validateStrongPassword, assertNicknameCompliant, assertUsernameCompliant } = require('./security');
const { sanitizeText } = require('./sanitize');

const assert = (condition, message) => {
  if (!condition) throw badRequest(message);
};

const PHONE_REGEX = /^1[3-9]\d{9}$/;

function requireString(value, field, { min = 1, max = 255, trim = true } = {}) {
  const str = typeof value === 'string' ? (trim ? value.trim() : value) : '';
  assert(str.length >= min, `${field}不能为空`);
  assert(str.length <= max, `${field}长度不能超过${max}个字符`);
  return str;
}

function optionalString(value, field, { max = 255 } = {}) {
  if (value === undefined || value === null || value === '') return null;
  const str = String(value).trim();
  assert(str.length <= max, `${field}长度不能超过${max}个字符`);
  return str;
}

const isPhone = (v) => PHONE_REGEX.test(String(v || '').trim());
const isUsername = (v) => USER.USERNAME_REGEX.test(String(v || '').trim());

function validatePhone(value) {
  const phone = String(value || '').trim();
  assert(isPhone(phone), '请输入正确的手机号');
  return phone;
}

function validateUsername(value) {
  const username = String(value || '').trim();
  assert(isUsername(username), '用户名需为4-16位字母、数字或下划线');
  assertUsernameCompliant(username);
  return username;
}

/** v0.11：注册 / 修改密码 / 重置密码统一使用强密码规则 */
function validatePassword(value) {
  return validateStrongPassword(value);
}

function validateNickname(value) {
  const nickname = requireString(value, '昵称', { min: USER.NICKNAME_MIN, max: USER.NICKNAME_MAX });
  assert(USER.NICKNAME_REGEX.test(nickname), '昵称只能包含中文、字母、数字或下划线');
  assertNicknameCompliant(nickname);
  return nickname;
}

/** 解析正整数 ID */
function parseId(value, field = 'ID') {
  const n = Number(value);
  assert(Number.isInteger(n) && n > 0, `${field}不合法`);
  return n;
}

/** 解析分页参数，强制为安全整数，避免 SQL 注入 */
function parsePage(query, defaultSize = DEMO.PAGE_SIZE, maxSize = DEMO.PAGE_SIZE_MAX) {
  let page = parseInt(query.page, 10);
  let pageSize = parseInt(query.pageSize, 10);
  if (!Number.isFinite(page) || page < 1) page = 1;
  if (!Number.isFinite(pageSize) || pageSize < 1) pageSize = defaultSize;
  pageSize = Math.min(pageSize, maxSize);
  return { page, pageSize, offset: (page - 1) * pageSize };
}

function parseCategory(value) {
  if (value === undefined || value === null || value === '' || value === '0' || value === 'all') return null;
  const n = Number(value);
  assert([1, 2, 3].includes(n), '作品分类不合法');
  return n;
}

function parseBoolInt(value, fallback = 0) {
  if (value === undefined || value === null || value === '') return fallback;
  if (value === true || value === 1 || value === '1' || value === 'true') return 1;
  if (value === false || value === 0 || value === '0' || value === 'false') return 0;
  throw badRequest('开关参数不合法');
}

/**
 * 标签归一化：支持数组、JSON 数组字符串、逗号分隔字符串。
 * 去空、去重、限制数量与单项长度。
 */
function normalizeTags(input) {
  let list = [];
  if (Array.isArray(input)) list = input;
  else if (typeof input === 'string' && input.trim()) {
    const raw = input.trim();
    if (raw.startsWith('[')) {
      try {
        const parsed = JSON.parse(raw);
        list = Array.isArray(parsed) ? parsed : [];
      } catch {
        throw badRequest('标签格式不合法');
      }
    } else {
      list = raw.split(/[,，\s]+/);
    }
  }

  const seen = new Set();
  const result = [];
  for (const item of list) {
    // 标签统一小写存储，并做去重
    const name = sanitizeText(String(item || '')).trim().toLowerCase();
    if (!name) continue;
    assert(name.length <= DEMO.TAG_NAME_MAX, `单个标签不能超过${DEMO.TAG_NAME_MAX}个字符`);
    if (seen.has(name)) continue;
    seen.add(name);
    result.push(name);
    assert(result.length <= DEMO.TAG_MAX_COUNT, `最多添加${DEMO.TAG_MAX_COUNT}个标签`);
  }
  return result;
}

function validatePlaylistTitle(value) {
  return requireString(value, '歌单标题', { min: 1, max: PLAYLIST.TITLE_MAX });
}

module.exports = {
  assert,
  requireString,
  optionalString,
  isPhone,
  isUsername,
  validatePhone,
  validateUsername,
  validatePassword,
  validateNickname,
  validatePlaylistTitle,
  parseId,
  parsePage,
  parseCategory,
  parseBoolInt,
  normalizeTags,
};
