-- v0.23.1 精华列表/社群时间线索引（只能执行一次；执行前备份）
ALTER TABLE `community_post`
  ADD INDEX `idx_post_featured_list` (`community_id`, `is_deleted`, `is_featured`, `featured_at`);
