-- =============================================================
-- 源起音乐 v0.1 -> v0.11 增量升级脚本
-- 仅新增字段 / 表与初始配置，不删除、不改动已有业务数据
-- 执行一次即可（重复执行会因字段已存在而报错）
-- =============================================================
USE `yuanyin_music`;
SET NAMES utf8mb4;

-- 1. 登录暴力破解防护
ALTER TABLE `user`
  ADD COLUMN `login_fail_count` INT NOT NULL DEFAULT 0 COMMENT '连续密码错误次数' AFTER `is_admin`,
  ADD COLUMN `login_locked_until` DATETIME NULL COMMENT '登录锁定截止时间' AFTER `login_fail_count`;

-- 2. 封面缩略图
ALTER TABLE `music_demo`
  ADD COLUMN `cover_thumb_url` VARCHAR(255) NULL COMMENT '封面缩略图（列表页使用）' AFTER `cover_url`;

-- 3. 上传配额统计
CREATE TABLE IF NOT EXISTS `upload_log` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `file_type` VARCHAR(16) NOT NULL COMMENT 'audio / image',
  `file_size` INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_upload_user_time` (`user_id`, `created_at`),
  KEY `idx_upload_type_time` (`file_type`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='上传配额统计表';

-- 4. 管理员操作留痕
CREATE TABLE IF NOT EXISTS `admin_operation_log` (
  `log_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `admin_id` INT UNSIGNED NOT NULL,
  `action` VARCHAR(64) NOT NULL COMMENT '操作标识',
  `target_type` VARCHAR(32) NULL COMMENT '目标类型',
  `target_id` INT UNSIGNED NULL COMMENT '目标ID',
  `detail` TEXT NULL COMMENT '操作详情',
  `ip` VARCHAR(64) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`log_id`),
  KEY `idx_admin_log_admin` (`admin_id`, `created_at`),
  KEY `idx_admin_log_time` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='管理员操作日志';

-- 5. 全局紧急开关
CREATE TABLE IF NOT EXISTS `system_setting` (
  `setting_key` VARCHAR(64) NOT NULL,
  `setting_value` VARCHAR(255) NOT NULL,
  `description` VARCHAR(255) NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='系统全局开关';

INSERT IGNORE INTO `system_setting` (`setting_key`, `setting_value`, `description`) VALUES
('register_enabled', '1', '新用户注册开关：1开启 0关闭'),
('publish_enabled', '1', '作品发布/上传开关：1开启 0关闭'),
('interaction_enabled', '1', '全站互动开关（收藏、歌单等）：1开启 0关闭');
