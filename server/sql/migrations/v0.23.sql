-- v0.23 增量迁移：个人合集、创作者标签、招募多成品、敏感词管理、登录审计
-- 兼容 v0.22 数据，不删除任何历史字段；可先备份后执行。

ALTER TABLE `user`
  ADD COLUMN `creator_tags` VARCHAR(100) DEFAULT NULL AFTER `bio`,
  ADD COLUMN `last_login_ip` VARCHAR(64) DEFAULT NULL AFTER `login_locked_until`,
  ADD COLUMN `last_login_at` DATETIME DEFAULT NULL AFTER `last_login_ip`,
  ADD COLUMN `last_login_device` VARCHAR(20) DEFAULT NULL AFTER `last_login_at`;

ALTER TABLE `community_post`
  ADD COLUMN `featured_at` DATETIME DEFAULT NULL AFTER `is_featured`;

CREATE TABLE IF NOT EXISTS `work_collection` (
  `collection_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `title` VARCHAR(50) NOT NULL,
  `description` VARCHAR(200) DEFAULT NULL,
  `cover_url` VARCHAR(255) DEFAULT NULL,
  `is_public` TINYINT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`collection_id`),
  KEY `idx_collection_user` (`user_id`, `is_public`),
  CONSTRAINT `fk_collection_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `work_collection_item` (
  `item_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `collection_id` INT UNSIGNED NOT NULL,
  `demo_id` INT UNSIGNED NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`item_id`),
  UNIQUE KEY `uk_collection_demo` (`collection_id`, `demo_id`),
  KEY `idx_item_order` (`collection_id`, `sort_order`),
  CONSTRAINT `fk_collection_item_collection` FOREIGN KEY (`collection_id`) REFERENCES `work_collection` (`collection_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `recruit_result` (
  `result_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `recruit_id` INT UNSIGNED NOT NULL,
  `demo_id` INT UNSIGNED NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`result_id`),
  UNIQUE KEY `uk_recruit_demo` (`recruit_id`, `demo_id`),
  KEY `idx_recruit_result` (`recruit_id`, `created_at`),
  CONSTRAINT `fk_recruit_result_recruit` FOREIGN KEY (`recruit_id`) REFERENCES `recruit_post` (`recruit_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sensitive_word` (
  `word_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `word` VARCHAR(50) NOT NULL,
  `category` TINYINT NOT NULL DEFAULT 2,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`word_id`),
  UNIQUE KEY `uk_sensitive_word` (`word`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `sensitive_word` (`word`, `category`) VALUES
  ('加微信', 2), ('代刷', 2), ('博彩', 3), ('色情', 1);
