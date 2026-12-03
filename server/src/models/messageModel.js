/**
 * 私信数据访问层（单向删除、会话聚合、30 天保留）。
 */
const db = require('../config/db');

async function send({ fromUserId, toUserId, content, messageType, refId, tag }) {
  const result = await db.execute(
    'INSERT INTO private_message (from_user_id, to_user_id, content, message_type, ref_id, tag) VALUES (?, ?, ?, ?, ?, ?)',
    [fromUserId, toUserId, content, messageType, refId || null, tag || null]
  );
  return result.insertId;
}

async function conversations(userId) {
  const peers = await db.query(
    `SELECT peer_id, MAX(message_id) AS last_id
     FROM (
       SELECT message_id, IF(from_user_id = ?, to_user_id, from_user_id) AS peer_id
       FROM private_message
       WHERE (from_user_id = ? AND deleted_by_sender = 0) OR (to_user_id = ? AND deleted_by_receiver = 0)
     ) t GROUP BY peer_id ORDER BY last_id DESC`,
    [userId, userId, userId]
  );
  if (!peers.length) return [];

  const ids = peers.map((row) => row.last_id);
  const [messages, users, unread] = await Promise.all([
    db.query('SELECT * FROM private_message WHERE message_id IN (?)', [ids]),
    db.query(
      'SELECT user_id, username, nickname, avatar, delete_status FROM `user` WHERE user_id IN (?)',
      [peers.map((row) => row.peer_id)]
    ),
    db.query(
      'SELECT from_user_id, COUNT(*) AS total FROM private_message WHERE to_user_id = ? AND is_read = 0 AND deleted_by_receiver = 0 GROUP BY from_user_id',
      [userId]
    ),
  ]);
  const msgMap = new Map(messages.map((row) => [row.message_id, row]));
  const userMap = new Map(users.map((row) => [row.user_id, row]));
  const unreadMap = new Map(unread.map((row) => [row.from_user_id, Number(row.total)]));
  return peers.map((row) => {
    const last = msgMap.get(row.last_id);
    const peer = userMap.get(row.peer_id) || {};
    return {
      peer: {
        userId: row.peer_id,
        nickname: Number(peer.delete_status) === 2 ? '已注销用户' : peer.nickname || '用户',
        avatar: peer.avatar || null,
      },
      lastMessage: last ? { messageId: last.message_id, content: last.content, type: last.message_type, tag: last.tag, createdAt: last.created_at } : null,
      unread: unreadMap.get(row.peer_id) || 0,
    };
  });
}

async function conversationMessages(userId, peerId, { pageSize, offset }) {
  const rows = await db.query(
    `SELECT * FROM private_message
     WHERE ((from_user_id = ? AND to_user_id = ? AND deleted_by_sender = 0)
        OR (from_user_id = ? AND to_user_id = ? AND deleted_by_receiver = 0))
     ORDER BY created_at ASC, message_id ASC LIMIT ? OFFSET ?`,
    [userId, peerId, peerId, userId, pageSize, offset]
  );
  await db.execute('UPDATE private_message SET is_read = 1 WHERE from_user_id = ? AND to_user_id = ? AND is_read = 0', [
    peerId,
    userId,
  ]);
  return rows;
}

async function deleteConversation(userId, peerId) {
  await db.execute('UPDATE private_message SET deleted_by_sender = 1 WHERE from_user_id = ? AND to_user_id = ?', [userId, peerId]);
  await db.execute('UPDATE private_message SET deleted_by_receiver = 1 WHERE from_user_id = ? AND to_user_id = ?', [peerId, userId]);
}

async function findById(messageId) {
  const rows = await db.query('SELECT * FROM private_message WHERE message_id = ? LIMIT 1', [messageId]);
  return rows[0] || null;
}

async function deleteMessage(userId, message) {
  if (Number(message.from_user_id) === Number(userId)) {
    await db.execute('UPDATE private_message SET deleted_by_sender = 1 WHERE message_id = ?', [message.message_id]);
  } else if (Number(message.to_user_id) === Number(userId)) {
    await db.execute('UPDATE private_message SET deleted_by_receiver = 1 WHERE message_id = ?', [message.message_id]);
  }
}

async function unreadTotal(userId) {
  const rows = await db.query('SELECT COUNT(*) AS total FROM private_message WHERE to_user_id = ? AND is_read = 0 AND deleted_by_receiver = 0', [
    userId,
  ]);
  return Number(rows[0].total);
}

async function cleanup(days = 30) {
  const result = await db.query('DELETE FROM private_message WHERE created_at < DATE_SUB(NOW(), INTERVAL ? DAY)', [days]);
  return Number(result.affectedRows || 0);
}

module.exports = { send, conversations, conversationMessages, deleteConversation, findById, deleteMessage, unreadTotal, cleanup };
