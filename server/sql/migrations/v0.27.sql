-- v0.27：答题玩法、Demo 共创接力、大模型进阶助手
-- 纯增量；不修改 v0.25/v0.26 既有字段语义。执行前请先备份。
SET NAMES utf8mb4;

ALTER TABLE `user`
  ADD COLUMN `quiz_notify` TINYINT NOT NULL DEFAULT 1 COMMENT '答对自定义题目时是否通知 1是0否' AFTER `guestbook_enabled`;

ALTER TABLE `quiz_session`
  ADD COLUMN `quiz_type` VARCHAR(32) NOT NULL DEFAULT 'creator_guess' COMMENT 'creator_guess/guess_name/guess_category/creator_custom/challenge' AFTER `mode`;

CREATE TABLE IF NOT EXISTS `creator_quiz` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `demo_id` INT UNSIGNED NOT NULL,
  `creator_id` INT UNSIGNED NOT NULL,
  `question` VARCHAR(200) NOT NULL,
  `options` JSON NOT NULL,
  `correct_index` TINYINT NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_creator_quiz_demo` (`demo_id`, `id`),
  KEY `idx_creator_quiz_creator` (`creator_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='创作者自定义答题';

CREATE TABLE IF NOT EXISTS `creator_quiz_attempt` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `quiz_id` BIGINT UNSIGNED NOT NULL,
  `demo_id` INT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `selected_index` TINYINT NOT NULL,
  `is_correct` TINYINT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_cqa_quiz` (`quiz_id`, `created_at`),
  KEY `idx_cqa_demo_user` (`demo_id`, `user_id`, `created_at`),
  KEY `idx_cqa_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='自定义答题记录（仅统计，不公开用户）';

CREATE TABLE IF NOT EXISTS `challenge_quiz` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `challenge_id` BIGINT UNSIGNED NOT NULL,
  `source_demo_id` INT UNSIGNED NULL,
  `audio_url` VARCHAR(255) NOT NULL,
  `question` VARCHAR(200) NOT NULL,
  `options` JSON NOT NULL,
  `correct_index` TINYINT NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_challenge_quiz_challenge` (`challenge_id`, `id`),
  KEY `idx_challenge_quiz_source` (`source_demo_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='主题挑战专属答题';

CREATE TABLE IF NOT EXISTS `challenge_quiz_attempt` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `quiz_id` BIGINT UNSIGNED NOT NULL,
  `challenge_id` BIGINT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `selected_index` TINYINT NOT NULL,
  `is_correct` TINYINT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_chqa_user` (`user_id`, `challenge_id`, `created_at`),
  KEY `idx_chqa_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='挑战答题记录（个人成绩）';

CREATE TABLE IF NOT EXISTS `relay_activity` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `initiator_type` TINYINT NOT NULL DEFAULT 1 COMMENT '1全站 2社群',
  `community_id` INT UNSIGNED NULL,
  `owner_id` INT UNSIGNED NOT NULL,
  `title` VARCHAR(100) NOT NULL,
  `intro` VARCHAR(1000) NOT NULL,
  `rules` VARCHAR(1000) NULL,
  `bars_total` TINYINT UNSIGNED NOT NULL DEFAULT 8,
  `bars_current` TINYINT UNSIGNED NOT NULL DEFAULT 0,
  `status` TINYINT NOT NULL DEFAULT 0 COMMENT '0招募 1进行 2完结 3归档',
  `start_at` DATETIME NOT NULL,
  `end_at` DATETIME NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_relay_status_time` (`status`, `start_at`, `end_at`),
  KEY `idx_relay_community` (`community_id`, `status`, `created_at`),
  KEY `idx_relay_owner` (`owner_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Demo 共创接力活动';

CREATE TABLE IF NOT EXISTS `relay_participant` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `activity_id` BIGINT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `queue_no` SMALLINT UNSIGNED NOT NULL,
  `status` TINYINT NOT NULL DEFAULT 1 COMMENT '1正常 2移除',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_relay_participant` (`activity_id`, `user_id`),
  UNIQUE KEY `uk_relay_queue` (`activity_id`, `queue_no`),
  KEY `idx_relay_participant_user` (`user_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='接力报名队列';

CREATE TABLE IF NOT EXISTS `relay_segment` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `activity_id` BIGINT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `bar_no` SMALLINT UNSIGNED NOT NULL,
  `audio_url` VARCHAR(255) NOT NULL,
  `duration_sec` INT UNSIGNED NOT NULL DEFAULT 0,
  `note` VARCHAR(500) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_relay_segment_bar` (`activity_id`, `bar_no`),
  UNIQUE KEY `uk_relay_segment_user` (`activity_id`, `user_id`),
  KEY `idx_relay_segment_activity` (`activity_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='接力片段';

CREATE TABLE IF NOT EXISTS `ai_call_log` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `capability` VARCHAR(32) NOT NULL,
  `provider` VARCHAR(32) NOT NULL DEFAULT 'openai-compatible',
  `model` VARCHAR(64) NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'success',
  `error_code` VARCHAR(32) NULL,
  `latency_ms` INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_ai_call_user_date` (`user_id`, `created_at`),
  KEY `idx_ai_call_created` (`created_at`),
  KEY `idx_ai_call_capability` (`capability`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='大模型调用日志';

CREATE TABLE IF NOT EXISTS `ai_generation` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `capability` VARCHAR(32) NOT NULL,
  `content` MEDIUMTEXT NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_ai_generation_user` (`user_id`, `created_at`),
  KEY `idx_ai_generation_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='大模型生成结果（供举报与问题排查）';

INSERT IGNORE INTO `system_setting` (`setting_key`, `setting_value`, `description`) VALUES
  ('feature_CREATOR_QUIZ', '1', '创作者自定义答题'),
  ('feature_CHALLENGE_QUIZ', '1', '主题挑战专属答题'),
  ('feature_RELAY', '1', 'Demo 共创接力'),
  ('feature_AI_ASSISTANT', '1', '大模型进阶助手'),
  ('feature_GUESS_NAME', '1', '猜歌名'),
  ('feature_GUESS_CATEGORY', '1', '猜分类'),
  ('ai_enabled', '0', '大模型总开关'),
  ('ai_provider', 'openai-compatible', '大模型服务商'),
  ('ai_base_url', 'https://api.openai.com/v1', 'OpenAI 兼容接口地址'),
  ('ai_api_key', '', '大模型 API Key'),
  ('ai_model', 'gpt-4o-mini', '大模型名称'),
  ('ai_daily_limit', '10', '单用户每日次数');
