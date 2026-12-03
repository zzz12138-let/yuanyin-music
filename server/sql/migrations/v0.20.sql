-- v0.20 第二阶段：社区社交层增量
-- 兼容现有数据，不删除、不重建业务表
SET NAMES utf8mb4;

-- 用户隐私与禁言到期
ALTER TABLE `user`
  ADD COLUMN `mute_until` DATETIME NULL COMMENT '禁言截止时间，NULL 表示未禁言' AFTER `status`,
  ADD COLUMN `follow_public` TINYINT NOT NULL DEFAULT 0 COMMENT '关注/粉丝列表是否公开' AFTER `bio`,
  ADD COLUMN `reject_stranger_message` TINYINT NOT NULL DEFAULT 0 COMMENT '拒收陌生人私信：1 开启' AFTER `follow_public`;

ALTER TABLE `music_demo`
  ADD COLUMN `comment_enabled` TINYINT NOT NULL DEFAULT 1 COMMENT '评论区开关' AFTER `allow_download`;

-- 通用评论：1作品 2社群帖子 3招募帖
ALTER TABLE `comment`
  ADD COLUMN `target_type` TINYINT NOT NULL DEFAULT 1 COMMENT '1作品 2社群帖子 3招募帖' AFTER `demo_id`,
  ADD COLUMN `target_id` INT UNSIGNED NULL COMMENT '目标ID' AFTER `target_type`,
  ADD COLUMN `is_pinned` TINYINT NOT NULL DEFAULT 0 COMMENT '作者置顶' AFTER `like_count`;

UPDATE `comment` SET `target_id` = `demo_id` WHERE `target_id` IS NULL;
ALTER TABLE `comment` MODIFY `target_id` INT UNSIGNED NOT NULL;
ALTER TABLE `comment` ADD KEY `idx_comment_target` (`target_type`, `target_id`, `created_at`);

CREATE TABLE IF NOT EXISTS `comment_like` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `comment_id` INT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_comment_like` (`comment_id`, `user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='评论点赞';

-- 私信扩展：卡片、招募标签、双向删除
ALTER TABLE `private_message`
  ADD COLUMN `message_type` TINYINT NOT NULL DEFAULT 1 COMMENT '1文字 2作品 3歌单 4社群 5招募' AFTER `content`,
  ADD COLUMN `ref_id` INT UNSIGNED NULL COMMENT '卡片对象ID' AFTER `message_type`,
  ADD COLUMN `tag` VARCHAR(20) NULL COMMENT 'recruit 等业务标签' AFTER `ref_id`,
  ADD COLUMN `deleted_by_sender` TINYINT NOT NULL DEFAULT 0 AFTER `is_read`,
  ADD COLUMN `deleted_by_receiver` TINYINT NOT NULL DEFAULT 0 AFTER `deleted_by_sender`;

ALTER TABLE `private_message`
  ADD KEY `idx_pm_from_to_time` (`from_user_id`, `to_user_id`, `created_at`),
  ADD KEY `idx_pm_to_read` (`to_user_id`, `is_read`);

CREATE TABLE IF NOT EXISTS `notification` (
  `notification_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `type` VARCHAR(24) NOT NULL COMMENT 'comment/like/follow/message/system/recruit/penalty/report',
  `title` VARCHAR(100) NOT NULL,
  `content` VARCHAR(500) NULL,
  `link` VARCHAR(255) NULL,
  `is_read` TINYINT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`notification_id`),
  KEY `idx_notify_user` (`user_id`, `is_read`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='站内通知';

CREATE TABLE IF NOT EXISTS `community` (
  `community_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `owner_id` INT UNSIGNED NOT NULL,
  `name` VARCHAR(40) NOT NULL,
  `community_no` VARCHAR(16) NOT NULL,
  `description` VARCHAR(300) NULL,
  `cover_url` VARCHAR(255) NULL,
  `announcement` VARCHAR(500) NULL,
  `join_mode` TINYINT NOT NULL DEFAULT 1 COMMENT '1公开 2密码 3申请',
  `join_password_hash` VARCHAR(100) NULL,
  `is_public` TINYINT NOT NULL DEFAULT 1 COMMENT '0私密：不在广场展示',
  `member_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `post_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `status` TINYINT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`community_id`),
  UNIQUE KEY `uk_community_no` (`community_no`),
  KEY `idx_community_public` (`is_public`, `created_at`),
  KEY `idx_community_owner` (`owner_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='兴趣社群';

CREATE TABLE IF NOT EXISTS `community_member` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `community_id` INT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `role` TINYINT NOT NULL DEFAULT 3 COMMENT '1群主 2管理员 3成员',
  `status` TINYINT NOT NULL DEFAULT 1 COMMENT '1正常 2社群黑名单',
  `joined_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_community_member` (`community_id`, `user_id`),
  KEY `idx_member_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='社群成员';

CREATE TABLE IF NOT EXISTS `community_apply` (
  `apply_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `community_id` INT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `reason` VARCHAR(200) NULL,
  `status` TINYINT NOT NULL DEFAULT 0 COMMENT '0待审 1通过 2拒绝',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `handled_at` DATETIME NULL,
  `handler_id` INT UNSIGNED NULL,
  PRIMARY KEY (`apply_id`),
  KEY `idx_apply_community` (`community_id`, `status`, `created_at`),
  KEY `idx_apply_user` (`user_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='入群申请';

CREATE TABLE IF NOT EXISTS `community_post` (
  `post_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `community_id` INT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `content` TEXT NOT NULL,
  `images` TEXT NULL COMMENT 'JSON 数组，最多 9 张',
  `is_pinned` TINYINT NOT NULL DEFAULT 0,
  `like_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `comment_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `comment_enabled` TINYINT NOT NULL DEFAULT 1,
  `is_deleted` TINYINT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`post_id`),
  KEY `idx_post_community` (`community_id`, `is_deleted`, `is_pinned`, `created_at`),
  KEY `idx_post_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='社群帖子';

CREATE TABLE IF NOT EXISTS `community_post_like` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `post_id` INT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_post_like` (`post_id`, `user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='帖子点赞';

CREATE TABLE IF NOT EXISTS `community_blacklist` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `community_id` INT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_community_blacklist` (`community_id`, `user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='社群黑名单';

CREATE TABLE IF NOT EXISTS `recruit_post` (
  `recruit_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `title` VARCHAR(80) NOT NULL,
  `content` TEXT NOT NULL,
  `images` TEXT NULL COMMENT 'JSON 数组',
  `tags` VARCHAR(255) NULL COMMENT '逗号分隔',
  `status` TINYINT NOT NULL DEFAULT 1 COMMENT '1招募中 2已招满 3已完结',
  `result_demo_id` INT UNSIGNED NULL,
  `comment_enabled` TINYINT NOT NULL DEFAULT 1,
  `last_active_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `is_deleted` TINYINT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`recruit_id`),
  KEY `idx_recruit_status` (`status`, `is_deleted`, `created_at`),
  KEY `idx_recruit_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='联合创作招募';

CREATE TABLE IF NOT EXISTS `penalty` (
  `penalty_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `admin_id` INT UNSIGNED NOT NULL,
  `level` TINYINT NOT NULL COMMENT '1内容下架 2警告 3禁言 4封禁',
  `reason` VARCHAR(255) NOT NULL,
  `content_type` TINYINT NULL,
  `content_id` INT UNSIGNED NULL,
  `mute_days` INT NULL,
  `start_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `end_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`penalty_id`),
  KEY `idx_penalty_user` (`user_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='分级处罚记录';

CREATE TABLE IF NOT EXISTS `appeal` (
  `appeal_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `penalty_id` INT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `content` VARCHAR(500) NOT NULL,
  `status` TINYINT NOT NULL DEFAULT 0 COMMENT '0待处理 1维持 2撤销',
  `handler_id` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `handled_at` DATETIME NULL,
  PRIMARY KEY (`appeal_id`),
  KEY `idx_appeal_status` (`status`, `created_at`),
  KEY `idx_appeal_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='处罚申诉';
