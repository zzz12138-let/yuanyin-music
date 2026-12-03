-- v0.25 回滚：先关闭功能开关，再执行；保留既有用户/作品/社群数据。
DROP TABLE IF EXISTS feature_metrics_daily;
DROP TABLE IF EXISTS collab_drafts;
DROP TABLE IF EXISTS demo_like_logs;
DROP TABLE IF EXISTS user_levels;
DROP TABLE IF EXISTS group_admins;
DROP TABLE IF EXISTS demo_journals;
DROP TABLE IF EXISTS challenge_entries;
DROP TABLE IF EXISTS challenges;
DROP TABLE IF EXISTS collection_notes;
DROP TABLE IF EXISTS creator_guestbook;
DROP TABLE IF EXISTS demo_versions;
DROP INDEX idx_demo_tags_tag_created ON demo_tag;
ALTER TABLE music_demo DROP COLUMN current_version;
ALTER TABLE `user` DROP COLUMN user_level, DROP COLUMN guestbook_enabled;
