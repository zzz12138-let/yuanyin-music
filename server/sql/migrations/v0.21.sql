-- v0.21 体验优化增量（纯增量，兼容 v0.20 数据）
ALTER TABLE `community_post` ADD COLUMN `demo_id` INT UNSIGNED NULL COMMENT '帖子插入的作品ID' AFTER `images`;
ALTER TABLE `community` ADD COLUMN `last_post_at` DATETIME NULL COMMENT '最近发帖时间' AFTER `activity_score`;
UPDATE `community` c
SET c.`last_post_at` = (
  SELECT MAX(p.`created_at`) FROM `community_post` p
  WHERE p.`community_id` = c.`community_id` AND p.`is_deleted` = 0
);
