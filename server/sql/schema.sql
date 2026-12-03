-- =============================================================
-- 源起音乐 v0.1 · 数据库结构（MySQL 8.0）
-- 最终交付版：标签全站公共、分享字段内嵌作品表、歌单默认私密
-- 说明：本脚本可重复执行（先删后建），仅用于开发/测试环境
-- =============================================================
DROP DATABASE IF EXISTS `yuanyin_music`;
CREATE DATABASE `yuanyin_music` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `yuanyin_music`;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- -------------------------------------------------------------
-- 1. 用户表
-- -------------------------------------------------------------
DROP TABLE IF EXISTS `user`;
CREATE TABLE `user` (
  `user_id` INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '用户ID',
  `username` VARCHAR(32) NOT NULL COMMENT '用户名，4-16位字母数字下划线，注册后不可改',
  `password` VARCHAR(255) NOT NULL COMMENT 'bcrypt 加密密码',
  `phone` VARCHAR(20) NOT NULL COMMENT '手机号',
  `nickname` VARCHAR(50) NOT NULL COMMENT '昵称，允许重名',
  `avatar` VARCHAR(255) NOT NULL DEFAULT '/uploads/avatar/default.png' COMMENT '头像地址',
  `bio` TEXT NULL COMMENT '个人简介',
  `status` TINYINT NOT NULL DEFAULT 0 COMMENT '0正常 1禁言 2永久封禁',
  `is_admin` TINYINT NOT NULL DEFAULT 0 COMMENT '0普通用户 1管理员',
  `login_fail_count` INT NOT NULL DEFAULT 0 COMMENT '连续密码错误次数',
  `login_locked_until` DATETIME NULL COMMENT '登录锁定截止时间',
  `nickname_modify_time` DATETIME NULL COMMENT '昵称上次修改时间，30天冷却',
  `delete_status` TINYINT NOT NULL DEFAULT 0 COMMENT '0正常 1冷静期 2已注销',
  `delete_time` DATETIME NULL COMMENT '注销申请时间',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `uk_user_username` (`username`),
  UNIQUE KEY `uk_user_phone` (`phone`),
  KEY `idx_user_status` (`status`),
  KEY `idx_user_delete_status` (`delete_status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户表';

-- -------------------------------------------------------------
-- 2. 作品表（分享密钥内嵌）
-- -------------------------------------------------------------
DROP TABLE IF EXISTS `music_demo`;
CREATE TABLE `music_demo` (
  `demo_id` INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '作品ID',
  `user_id` INT UNSIGNED NOT NULL COMMENT '发布者ID',
  `title` VARCHAR(100) NOT NULL COMMENT '作品标题',
  `description` TEXT NULL COMMENT '作品简介',
  `lyrics` TEXT NULL COMMENT '纯文字歌词',
  `category` TINYINT NOT NULL DEFAULT 2 COMMENT '1完整作品 2片段草稿 3纯器乐',
  `cover_url` VARCHAR(255) NULL COMMENT '封面地址',
  `cover_thumb_url` VARCHAR(255) NULL COMMENT '封面缩略图（列表页）',
  `audio_url` VARCHAR(255) NOT NULL COMMENT '音频地址',
  `duration` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '时长（秒）',
  `file_size` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '文件大小（字节）',
  `play_count` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '播放量',
  `like_count` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '点赞数（预留）',
  `collect_count` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '收藏数',
  `is_public` TINYINT NOT NULL DEFAULT 1 COMMENT '0私密 1公开',
  `is_blocked` TINYINT NOT NULL DEFAULT 0 COMMENT '管理员下架 0否 1是',
  `allow_download` TINYINT NOT NULL DEFAULT 0 COMMENT '0不允许 1允许',
  `comment_status` TINYINT NOT NULL DEFAULT 1 COMMENT '评论区开关（预留）',
  `edit_count` INT NOT NULL DEFAULT 0 COMMENT '已修改次数，上限3',
  `is_deleted` TINYINT NOT NULL DEFAULT 0 COMMENT '0正常 1回收站 2永久删除',
  `delete_time` DATETIME NULL COMMENT '删除时间，30天冷静期',
  `share_key` VARCHAR(64) NULL COMMENT '私密分享密钥',
  `share_expire` DATETIME NULL COMMENT '分享过期时间，NULL 为永久有效',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`demo_id`),
  UNIQUE KEY `uk_demo_share_key` (`share_key`),
  KEY `idx_demo_user` (`user_id`),
  KEY `idx_demo_list` (`is_public`, `is_deleted`, `created_at`),
  KEY `idx_demo_delete_time` (`is_deleted`, `delete_time`),
  CONSTRAINT `fk_demo_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='作品表';

-- -------------------------------------------------------------
-- 3. 标签体系（全站公共资源，不归属单个用户）
-- -------------------------------------------------------------
DROP TABLE IF EXISTS `tag`;
CREATE TABLE `tag` (
  `tag_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tag_name` VARCHAR(32) NOT NULL COMMENT '标签名，统一小写存储',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`tag_id`),
  UNIQUE KEY `uk_tag_name` (`tag_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='公共标签表';

DROP TABLE IF EXISTS `demo_tag`;
CREATE TABLE `demo_tag` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `demo_id` INT UNSIGNED NOT NULL,
  `tag_id` INT UNSIGNED NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_demo_tag` (`demo_id`, `tag_id`),
  KEY `idx_demo_tag_tag` (`tag_id`),
  CONSTRAINT `fk_demo_tag_demo` FOREIGN KEY (`demo_id`) REFERENCES `music_demo` (`demo_id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_demo_tag_tag` FOREIGN KEY (`tag_id`) REFERENCES `tag` (`tag_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='作品标签关联表';

-- -------------------------------------------------------------
-- 4. 收藏与歌单
-- -------------------------------------------------------------
DROP TABLE IF EXISTS `user_collect`;
CREATE TABLE `user_collect` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `demo_id` INT UNSIGNED NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_collect_user_demo` (`user_id`, `demo_id`),
  KEY `idx_collect_demo` (`demo_id`),
  CONSTRAINT `fk_collect_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_collect_demo` FOREIGN KEY (`demo_id`) REFERENCES `music_demo` (`demo_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='作品收藏表';

DROP TABLE IF EXISTS `playlist`;
CREATE TABLE `playlist` (
  `playlist_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL COMMENT '创建者ID',
  `title` VARCHAR(100) NOT NULL COMMENT '歌单标题',
  `description` TEXT NULL COMMENT '歌单简介',
  `cover_url` VARCHAR(255) NULL COMMENT '歌单封面',
  `is_public` TINYINT NOT NULL DEFAULT 0 COMMENT '0私密（默认） 1公开',
  `collect_count` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '被收藏数',
  `is_deleted` TINYINT NOT NULL DEFAULT 0 COMMENT '0正常 1回收站 2永久删除',
  `delete_time` DATETIME NULL COMMENT '删除时间',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`playlist_id`),
  KEY `idx_playlist_user` (`user_id`),
  KEY `idx_playlist_public` (`is_public`, `is_deleted`, `created_at`),
  CONSTRAINT `fk_playlist_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='歌单表';

DROP TABLE IF EXISTS `playlist_item`;
CREATE TABLE `playlist_item` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `playlist_id` INT UNSIGNED NOT NULL,
  `demo_id` INT UNSIGNED NOT NULL,
  `sort` INT NOT NULL DEFAULT 0 COMMENT '排序值，越小越靠前',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_playlist_demo` (`playlist_id`, `demo_id`),
  KEY `idx_playlist_item_sort` (`playlist_id`, `sort`),
  KEY `idx_playlist_item_demo` (`demo_id`),
  CONSTRAINT `fk_playlist_item_playlist` FOREIGN KEY (`playlist_id`) REFERENCES `playlist` (`playlist_id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_playlist_item_demo` FOREIGN KEY (`demo_id`) REFERENCES `music_demo` (`demo_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='歌单作品关联表';

DROP TABLE IF EXISTS `user_collect_playlist`;
CREATE TABLE `user_collect_playlist` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `playlist_id` INT UNSIGNED NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_plcollect_user` (`user_id`, `playlist_id`),
  KEY `idx_plcollect_playlist` (`playlist_id`),
  CONSTRAINT `fk_plcollect_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_plcollect_playlist` FOREIGN KEY (`playlist_id`) REFERENCES `playlist` (`playlist_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='歌单收藏表';

-- =============================================================
-- 第二阶段预留扩展表（仅结构，无业务逻辑）
-- =============================================================
DROP TABLE IF EXISTS `comment`;
CREATE TABLE `comment` (
  `comment_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `demo_id` INT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `content` VARCHAR(500) NOT NULL,
  `parent_id` INT UNSIGNED NOT NULL DEFAULT 0,
  `like_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `is_deleted` TINYINT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`comment_id`),
  KEY `idx_comment_demo` (`demo_id`, `created_at`),
  KEY `idx_comment_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='评论表（预留）';

DROP TABLE IF EXISTS `user_follow`;
CREATE TABLE `user_follow` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `follower_id` INT UNSIGNED NOT NULL,
  `following_id` INT UNSIGNED NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_follow` (`follower_id`, `following_id`),
  KEY `idx_following` (`following_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户关注表（预留）';

DROP TABLE IF EXISTS `user_blacklist`;
CREATE TABLE `user_blacklist` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `blocked_user_id` INT UNSIGNED NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_blacklist` (`user_id`, `blocked_user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='黑名单表（预留）';

DROP TABLE IF EXISTS `private_message`;
CREATE TABLE `private_message` (
  `message_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `from_user_id` INT UNSIGNED NOT NULL,
  `to_user_id` INT UNSIGNED NOT NULL,
  `content` VARCHAR(1000) NOT NULL,
  `is_read` TINYINT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`message_id`),
  KEY `idx_pm_conversation` (`from_user_id`, `to_user_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='私信表（预留）';

DROP TABLE IF EXISTS `user_play_queue`;
CREATE TABLE `user_play_queue` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `demo_id` INT UNSIGNED NOT NULL,
  `sort` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_queue_user_demo` (`user_id`, `demo_id`),
  KEY `idx_queue_user_sort` (`user_id`, `sort`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户播放队列表（预留，第一阶段前端 localStorage）';

DROP TABLE IF EXISTS `report`;
CREATE TABLE `report` (
  `report_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `reporter_id` INT UNSIGNED NOT NULL,
  `target_type` TINYINT NOT NULL COMMENT '1作品 2用户 3歌单 4评论',
  `target_id` INT UNSIGNED NOT NULL,
  `reason` VARCHAR(255) NOT NULL,
  `description` TEXT NULL,
  `status` TINYINT NOT NULL DEFAULT 0 COMMENT '0待处理 1已处理 2驳回',
  `handler_id` INT UNSIGNED NULL,
  `handle_time` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`report_id`),
  KEY `idx_report_status` (`status`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='举报表（后台预留页）';

-- =============================================================
-- v0.11 增量表：上传配额、管理员操作日志、全局紧急开关
-- =============================================================
DROP TABLE IF EXISTS `upload_log`;
CREATE TABLE `upload_log` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `file_type` VARCHAR(16) NOT NULL COMMENT 'audio / image',
  `file_size` INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_upload_user_time` (`user_id`, `created_at`),
  KEY `idx_upload_type_time` (`file_type`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='上传配额统计表';

DROP TABLE IF EXISTS `admin_operation_log`;
CREATE TABLE `admin_operation_log` (
  `log_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `admin_id` INT UNSIGNED NOT NULL,
  `action` VARCHAR(64) NOT NULL,
  `target_type` VARCHAR(32) NULL,
  `target_id` INT UNSIGNED NULL,
  `detail` TEXT NULL,
  `ip` VARCHAR(64) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`log_id`),
  KEY `idx_admin_log_admin` (`admin_id`, `created_at`),
  KEY `idx_admin_log_time` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='管理员操作日志';

DROP TABLE IF EXISTS `system_setting`;
CREATE TABLE `system_setting` (
  `setting_key` VARCHAR(64) NOT NULL,
  `setting_value` VARCHAR(255) NOT NULL,
  `description` VARCHAR(255) NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='系统全局开关';

SET FOREIGN_KEY_CHECKS = 1;

