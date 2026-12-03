/**
 * 私密分享：密钥存储于 music_demo.share_key / share_expire。
 */
const db = require('../config/db');
const demoModel = require('./demoModel');

const setShare = (demoId, shareKey, expireAt) => demoModel.setShare(demoId, shareKey, expireAt);
const clearShare = (demoId) => demoModel.clearShare(demoId);
const findByKey = (shareKey) => demoModel.findByShareKey(shareKey);

async function getByDemo(demoId) {
  const rows = await db.query('SELECT share_key, share_expire FROM music_demo WHERE demo_id = ? LIMIT 1', [demoId]);
  return rows[0] || null;
}

module.exports = { setShare, clearShare, findByKey, getByDemo };
