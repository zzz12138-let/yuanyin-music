-- v0.27 回滚：删除 v0.27 新增表与字段；请在备份后执行。
SET NAMES utf8mb4;
DROP TABLE IF EXISTS `creator_quiz_attempt`;
DROP TABLE IF EXISTS `creator_quiz`;
DROP TABLE IF EXISTS `challenge_quiz_attempt`;
DROP TABLE IF EXISTS `challenge_quiz`;
DROP TABLE IF EXISTS `relay_segment`;
DROP TABLE IF EXISTS `relay_participant`;
DROP TABLE IF EXISTS `relay_activity`;
DROP TABLE IF EXISTS `ai_generation`;
DROP TABLE IF EXISTS `ai_call_log`;
ALTER TABLE `quiz_session` DROP COLUMN `quiz_type`;
ALTER TABLE `user` DROP COLUMN `quiz_notify`;
DELETE FROM `system_setting` WHERE `setting_key` IN (
  'feature_CREATOR_QUIZ','feature_CHALLENGE_QUIZ','feature_RELAY','feature_AI_ASSISTANT','feature_GUESS_NAME','feature_GUESS_CATEGORY',
  'ai_enabled','ai_provider','ai_base_url','ai_api_key','ai_model','ai_daily_limit'
);
