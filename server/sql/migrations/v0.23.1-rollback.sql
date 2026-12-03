-- v0.23.1 回滚到 v0.23（执行前请先完整备份）
-- 注意：回收站中的合集在 v0.23 没有 deleted_at 字段，回滚前先清理，避免它们重新出现在列表。
DELETE FROM `work_collection` WHERE `deleted_at` IS NOT NULL;

ALTER TABLE `community_post` DROP INDEX `idx_post_featured_list`;
ALTER TABLE `community_post` DROP INDEX `idx_post_featured`;
ALTER TABLE `community_post` DROP INDEX `idx_post_community_created`;

ALTER TABLE `work_collection`
  DROP INDEX `idx_collection_deleted`,
  DROP INDEX `uk_collection_share`,
  DROP COLUMN `share_expires_at`,
  DROP COLUMN `share_key`,
  DROP COLUMN `deleted_at`;

ALTER TABLE `user` DROP COLUMN `creator_tags_updated_at`;

-- 兼容说明：v0.23.1-privacy.sql 将 user.phone 改为可空，以支持注销清空。
-- 回滚不强制改回 NOT NULL，避免已注销账号的 NULL 手机号导致失败；v0.23 代码可正常读取可空字段。
