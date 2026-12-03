-- v0.23.1 增量迁移：合集回收站/分享、标签冷却、社群索引
-- 兼容 v0.23 数据；本脚本含 ADD COLUMN，只能执行一次。

ALTER TABLE `user`
  ADD COLUMN `creator_tags_updated_at` DATETIME NULL COMMENT '创作标签最近修改时间' AFTER `creator_tags`;

ALTER TABLE `work_collection`
  ADD COLUMN `deleted_at` DATETIME NULL COMMENT '回收站删除时间' AFTER `is_public`,
  ADD COLUMN `share_key` VARCHAR(64) NULL COMMENT '私密合集分享 key' AFTER `deleted_at`,
  ADD COLUMN `share_expires_at` DATETIME NULL COMMENT '分享过期时间，NULL 为永久' AFTER `share_key`,
  ADD UNIQUE KEY `uk_collection_share` (`share_key`),
  ADD KEY `idx_collection_deleted` (`user_id`, `deleted_at`);

CREATE INDEX `idx_post_community_created` ON `community_post` (`community_id`, `is_deleted`, `created_at`);
CREATE INDEX `idx_post_featured` ON `community_post` (`is_featured`, `community_id`, `created_at`);
