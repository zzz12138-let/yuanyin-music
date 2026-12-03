-- v0.23.1 历史数据初始化：升级后执行一次，可重复执行。
-- 1) 按既有规则补算公开社群低活跃标记（90 天无新帖）
UPDATE `community`
SET `inactive` = CASE
  WHEN `is_public` = 1
   AND `status` = 0
   AND `dissolve_status` = 0
   AND COALESCE(`last_post_at`, `created_at`) < DATE_SUB(NOW(), INTERVAL 90 DAY)
  THEN 1 ELSE 0 END;

-- 2) 新增字段默认值（NULL 表示未修改/不在回收站/无分享）
UPDATE `user` SET `creator_tags_updated_at` = NULL WHERE `creator_tags_updated_at` IS NULL;
UPDATE `work_collection` SET `deleted_at` = NULL WHERE `deleted_at` IS NULL;
UPDATE `work_collection` SET `share_key` = NULL WHERE `share_key` = '';
