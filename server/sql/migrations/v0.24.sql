-- v0.24：听歌识创作者、人工精选、个人动态、社群轻签到
-- 只能执行一次；执行前请完整备份。

ALTER TABLE `user`
  ADD COLUMN `allow_quiz` TINYINT NOT NULL DEFAULT 1 COMMENT '允许作品进入玩法题库 1是0否';

ALTER TABLE `music_demo`
  ADD COLUMN `is_featured` TINYINT NOT NULL DEFAULT 0 COMMENT '人工精选 1是0否',
  ADD COLUMN `featured_at` DATETIME NULL COMMENT '精选时间',
  ADD INDEX `idx_demo_featured` (`is_featured`, `is_public`, `is_blocked`, `is_deleted`, `featured_at`),
  ADD INDEX `idx_demo_quiz` (`is_deleted`, `is_public`, `is_blocked`, `duration`, `user_id`);

CREATE TABLE IF NOT EXISTS `quiz_session` (
  `session_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `mode` ENUM('daily','practice') NOT NULL,
  `quiz_date` DATE NULL,
  `questions` JSON NOT NULL,
  `answers` JSON NULL,
  `score` SMALLINT NOT NULL DEFAULT 0,
  `total` SMALLINT NOT NULL DEFAULT 5,
  `max_streak` SMALLINT NOT NULL DEFAULT 0,
  `submitted` TINYINT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`session_id`),
  UNIQUE KEY `uk_quiz_daily` (`user_id`, `quiz_date`),
  KEY `idx_quiz_user_created` (`user_id`, `created_at`),
  KEY `idx_quiz_date` (`quiz_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='听歌识创作者会话';

CREATE TABLE IF NOT EXISTS `community_checkin` (
  `checkin_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `community_id` INT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `checkin_date` DATE NOT NULL,
  `streak` INT NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`checkin_id`),
  UNIQUE KEY `uk_community_checkin` (`community_id`, `user_id`, `checkin_date`),
  KEY `idx_checkin_community_date` (`community_id`, `checkin_date`),
  KEY `idx_checkin_user` (`user_id`, `checkin_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='社群每日签到';
