/**
 * 公共标签数据访问层。标签全站共享，统一小写存储。
 */
const db = require('../config/db');

const normalizeName = (name) => String(name || '').trim().toLowerCase();

/** 查找或创建标签，返回 tag_id */
const findOrCreate = async (name) => {
  const tagName = normalizeName(name);
  if (!tagName) return null;
  const result = await db.execute(
    'INSERT INTO `tag` (tag_name) VALUES (?) ON DUPLICATE KEY UPDATE tag_id = LAST_INSERT_ID(tag_id)',
    [tagName]
  );
  return result.insertId;
};

const findOrCreateMany = async (names) => {
  const ids = [];
  for (const name of names) {
    const id = await findOrCreate(name);
    if (id) ids.push(id);
  }
  return ids;
};

/** 覆盖式设置作品标签 */
const setDemoTags = async (demoId, tagIds) => {
  await db.execute('DELETE FROM `demo_tag` WHERE demo_id = ?', [demoId]);
  if (!tagIds.length) return;
  const values = tagIds.map(() => '(?, ?)').join(', ');
  const params = tagIds.flatMap((tagId) => [demoId, tagId]);
  await db.execute(`INSERT INTO \`demo_tag\` (demo_id, tag_id) VALUES ${values}`, params);
};

/** 批量查询作品标签，返回 Map<demoId, string[]> */
const getTagsByDemoIds = async (demoIds) => {
  const map = new Map();
  if (!demoIds.length) return map;
  const placeholders = demoIds.map(() => '?').join(', ');
  const rows = await db.query(
    `SELECT dt.demo_id, t.tag_name
     FROM \`demo_tag\` dt
     JOIN \`tag\` t ON t.tag_id = dt.tag_id
     WHERE dt.demo_id IN (${placeholders})
     ORDER BY dt.id ASC`,
    demoIds
  );
  for (const row of rows) {
    if (!map.has(row.demo_id)) map.set(row.demo_id, []);
    map.get(row.demo_id).push(row.tag_name);
  }
  return map;
};

module.exports = { normalizeName, findOrCreate, findOrCreateMany, setDemoTags, getTagsByDemoIds };
