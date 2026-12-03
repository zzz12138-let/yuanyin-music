-- v0.22 治理加固增量（纯增量）
ALTER TABLE `report`
  ADD COLUMN `remark` VARCHAR(500) NULL COMMENT '处理备注' AFTER `status`,
  ADD COLUMN `violation_type` VARCHAR(50) NULL COMMENT '违规类型' AFTER `remark`,
  ADD COLUMN `notify_reporter` TINYINT NOT NULL DEFAULT 1 COMMENT '是否通知举报人' AFTER `violation_type`;

CREATE TABLE IF NOT EXISTS `sensitive_log` (
  `log_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NULL,
  `scene` VARCHAR(30) NOT NULL COMMENT 'comment/post/message/recruit/demo',
  `content` VARCHAR(500) NOT NULL,
  `matched_word` VARCHAR(50) NOT NULL,
  `ip` VARCHAR(64) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`log_id`),
  KEY `idx_sensitive_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='敏感词拦截记录';

ALTER TABLE `community`
  ADD COLUMN `dissolve_status` TINYINT NOT NULL DEFAULT 0 COMMENT '0正常 1解散只读期 2已归档' AFTER `status`,
  ADD COLUMN `dissolve_at` DATETIME NULL COMMENT '申请解散时间' AFTER `dissolve_status`,
  ADD COLUMN `inactive` TINYINT NOT NULL DEFAULT 0 COMMENT '低活跃标记' AFTER `dissolve_at`;

ALTER TABLE `recruit_post` ADD COLUMN `archived_at` DATETIME NULL COMMENT '自动归档时间' AFTER `last_active_at`;
