-- v0.24 回滚到 v0.23.1；执行前先备份。
DROP TABLE IF EXISTS `community_checkin`;
DROP TABLE IF EXISTS `quiz_session`;

ALTER TABLE `music_demo`
  DROP INDEX `idx_demo_featured`,
  DROP INDEX `idx_demo_quiz`,
  DROP COLUMN `featured_at`,
  DROP COLUMN `is_featured`;

ALTER TABLE `user` DROP COLUMN `allow_quiz`;
