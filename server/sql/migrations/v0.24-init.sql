-- v0.24 可选初始化：可重复执行，不会删除业务数据。
UPDATE `user` SET `allow_quiz` = 1 WHERE `allow_quiz` IS NULL;
UPDATE `music_demo` SET `is_featured` = 0 WHERE `is_featured` IS NULL;
UPDATE `music_demo` SET `featured_at` = NULL WHERE `is_featured` = 0 AND `featured_at` IS NOT NULL;
