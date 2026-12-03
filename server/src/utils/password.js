/**
 * 密码哈希与校验。
 * 使用 bcryptjs（bcrypt 算法的纯 JS 实现，哈希格式与 bcrypt 完全兼容，避免原生编译）。
 */
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const SALT_ROUNDS = 10;

const hashPassword = (plain) => bcrypt.hash(plain, SALT_ROUNDS);
const verifyPassword = (plain, hash) => bcrypt.compare(plain, hash);

/**
 * 密码指纹：写入 JWT，修改密码后旧 token 自动失效。
 * 不直接暴露哈希本身，只取 sha256 前 16 位。
 */
const passwordFingerprint = (hash) => crypto.createHash('sha256').update(String(hash)).digest('hex').slice(0, 16);

module.exports = { hashPassword, verifyPassword, passwordFingerprint };
