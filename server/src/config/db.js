/**
 * MySQL 连接池。
 * 所有业务 SQL 必须通过 query/execute 的参数化接口执行，禁止拼接用户输入。
 */
const mysql = require('mysql2/promise');
const env = require('./env');

const pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.database,
  waitForConnections: true,
  connectionLimit: env.db.connectionLimit,
  queueLimit: 0,
  charset: 'utf8mb4',
  // 返回 Date 对象，由 mappers 统一转为 ISO 8601 字符串
  timezone: 'local',
  dateStrings: false,
  supportBigNumbers: true,
});

/** 参数化查询，返回记录数组 */
async function query(sql, params = []) {
  const [rows] = await pool.query(sql, params);
  return rows;
}

/** 参数化执行，返回 ResultSetHeader */
async function execute(sql, params = []) {
  const [result] = await pool.execute(sql, params);
  return result;
}

/** 事务封装，回调内使用 conn.query/conn.execute */
async function transaction(handler) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await handler(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function testConnection() {
  const conn = await pool.getConnection();
  await conn.ping();
  conn.release();
}

module.exports = { pool, query, execute, transaction, testConnection };
