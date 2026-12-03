-- v0.20.1：第二阶段预留字段（仅建结构，不做计算与展示）
SET NAMES utf8mb4;
ALTER TABLE `community`
  ADD COLUMN `activity_score` INT NOT NULL DEFAULT 0 COMMENT '预留：社群活跃度';
ALTER TABLE `community_post`
  ADD COLUMN `is_featured` TINYINT NOT NULL DEFAULT 0 COMMENT '预留：精华帖';
ALTER TABLE `community_member`
  ADD COLUMN `level` TINYINT NOT NULL DEFAULT 0 COMMENT '预留：成员等级';
