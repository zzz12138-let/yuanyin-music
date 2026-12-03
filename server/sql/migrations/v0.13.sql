-- v0.13：第二阶段预留表（仅结构，不写业务逻辑）
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `user_blacklist` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `blocked_user_id` INT UNSIGNED NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user_blocked` (`user_id`, `blocked_user_id`),
  KEY `idx_blocked_user` (`blocked_user_id`),
  CONSTRAINT `fk_blacklist_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_blacklist_blocked` FOREIGN KEY (`blocked_user_id`) REFERENCES `user` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户黑名单（预留）';


-- 管理员下架标记：与作者私密分开，保证下架后分享失效、恢复后分享自动恢复
SET @has_blocked := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'music_demo' AND COLUMN_NAME = 'is_blocked'
);
SET @ddl := IF(
  @has_blocked = 0,
  'ALTER TABLE `music_demo` ADD COLUMN `is_blocked` TINYINT NOT NULL DEFAULT 0 COMMENT ''管理员下架 0否 1是'' AFTER `is_public`',
  'SELECT 1'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
