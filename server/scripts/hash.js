/**
 * 生成 bcrypt 密码哈希：node scripts/hash.js 123456
 */
const bcrypt = require('bcryptjs');

const plain = process.argv[2];
if (!plain) {
  console.error('用法：node scripts/hash.js <明文密码>');
  process.exit(1);
}
const hash = bcrypt.hashSync(plain, 10);
console.log(hash);
