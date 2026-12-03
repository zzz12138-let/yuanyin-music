/**
 * JWT 签发与解析。
 * payload: { uid, adm, pv }，pv 为密码指纹，用于修改密码后让旧 token 失效。
 */
const jwt = require('jsonwebtoken');
const env = require('../config/env');

function signToken(user) {
  const { passwordFingerprint } = require('./password');
  return jwt.sign(
    {
      uid: user.user_id,
      adm: user.is_admin ? 1 : 0,
      pv: passwordFingerprint(user.password),
    },
    env.jwt.secret,
    { expiresIn: env.jwt.expiresIn }
  );
}

function verifyToken(token) {
  return jwt.verify(token, env.jwt.secret);
}

module.exports = { signToken, verifyToken };
