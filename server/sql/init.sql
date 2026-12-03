-- =============================================================
-- 源起音乐 v0.1 · 初始化测试数据（最终交付版）
-- 前置：已执行 schema.sql
-- 演示账号仅用于本地联调；公网部署前删除或重置（bcrypt 10 轮）
-- 管理员：admin（初始化密码仅用于本地演示；公开部署后必须立即修改）
-- =============================================================
USE `yuanyin_music`;
SET NAMES utf8mb4;

SET FOREIGN_KEY_CHECKS = 0;
TRUNCATE TABLE `demo_tag`;
TRUNCATE TABLE `user_collect_playlist`;
TRUNCATE TABLE `playlist_item`;
TRUNCATE TABLE `playlist`;
TRUNCATE TABLE `user_collect`;
TRUNCATE TABLE `tag`;
TRUNCATE TABLE `music_demo`;
TRUNCATE TABLE `user`;
SET FOREIGN_KEY_CHECKS = 1;

-- 1 管理员 + 5 普通用户
INSERT INTO `user`
(`user_id`, `username`, `password`, `phone`, `nickname`, `avatar`, `bio`, `status`, `is_admin`, `nickname_modify_time`, `created_at`) VALUES
(1, 'admin',   '$2a$10$Unsq8BIcDdXoYkZIBWFHCOeKS8TsV8jwGl4FGMsJ6knV.VvOlAHLu', '13800000000', '站长',     '/uploads/avatar/default.png', '源起音乐管理员，负责日常内容维护与举报处理。', 0, 1, NULL, DATE_SUB(NOW(), INTERVAL 120 DAY)),
(2, 'shanye',  '$2a$10$6.h5ZO6OyCZZjItORyYU5enJhNpQXyG1qweJgOQ3BuqOIJDIg/TrO', '13800000001', '山野拾音', '/uploads/avatar/default.png', '在城市的缝隙里收集声音，写一些不着急的歌。', 0, 0, NULL, DATE_SUB(NOW(), INTERVAL 90 DAY)),
(3, 'musheng', '$2a$10$6.h5ZO6OyCZZjItORyYU5enJhNpQXyG1qweJgOQ3BuqOIJDIg/TrO', '13800000002', '沐声',     '/uploads/avatar/default.png', '卧室音乐人，吉他手，偶尔唱两句。', 0, 0, NULL, DATE_SUB(NOW(), INTERVAL 80 DAY)),
(4, 'bantang', '$2a$10$6.h5ZO6OyCZZjItORyYU5enJhNpQXyG1qweJgOQ3BuqOIJDIg/TrO', '13800000003', '半糖去冰', '/uploads/avatar/default.png', '写歌像调饮料，糖少一点，冰多一点。', 0, 0, NULL, DATE_SUB(NOW(), INTERVAL 60 DAY)),
(5, 'yehang',  '$2a$10$6.h5ZO6OyCZZjItORyYU5enJhNpQXyG1qweJgOQ3BuqOIJDIg/TrO', '13800000004', '夜航船',   '/uploads/avatar/default.png', '凌晨写歌，白天补觉。', 0, 0, NULL, DATE_SUB(NOW(), INTERVAL 45 DAY)),
(6, 'qinghe',  '$2a$10$6.h5ZO6OyCZZjItORyYU5enJhNpQXyG1qweJgOQ3BuqOIJDIg/TrO', '13800000005', '青禾',     '/uploads/avatar/default.png', '钢琴与器乐，记录窗外的天气。', 0, 0, NULL, DATE_SUB(NOW(), INTERVAL 30 DAY));

-- 公共标签（小写存储）
INSERT INTO `tag` (`tag_id`, `tag_name`) VALUES
(1, '民谣'), (2, '流行'), (3, '钢琴'), (4, '器乐'), (5, '城市'),
(6, '治愈'), (7, '独立'), (8, '电子'), (9, '吉他'), (10, '未完成');

-- 10 首公开作品（三种分类）+ 1 首私密作品（验证可见性与分享）
-- 音频/封面由 server/scripts/gen-fixtures.js 生成，字段时长与文件一致
INSERT INTO `music_demo`
(`demo_id`, `user_id`, `title`, `description`, `lyrics`, `category`, `cover_url`, `audio_url`, `duration`, `file_size`, `play_count`, `like_count`, `collect_count`, `is_public`, `allow_download`, `comment_status`, `edit_count`, `is_deleted`, `created_at`) VALUES
(1, 2, '列车经过的清晨', '写给每个赶早班车的人。副歌的鼓点采样了地铁进站的声音。', '窗外的站台往后退\n你把昨天折进口袋\n列车经过的清晨\n我们都还没醒过来', 1, '/uploads/cover/demo-1.png', '/uploads/audio/demo-1.wav', 30, 960044, 128, 0, 2, 1, 1, 1, 0, 0, DATE_SUB(NOW(), INTERVAL 12 DAY)),
(2, 3, '晚风与旧信', '一首关于旧信的民谣，录音时保留了很多房间的杂音。', '晚风翻过旧信\n字迹已经变浅\n我把没说完的话\n留在副歌里面', 1, '/uploads/cover/demo-2.png', '/uploads/audio/demo-2.wav', 30, 960044, 86, 0, 1, 1, 0, 1, 1, 0, DATE_SUB(NOW(), INTERVAL 11 DAY)),
(3, 4, '副歌还没写完', '一个卡在副歌的草稿，想听听大家的意见。', NULL, 2, '/uploads/cover/demo-3.png', '/uploads/audio/demo-3.wav', 30, 960044, 42, 0, 0, 1, 0, 1, 0, 0, DATE_SUB(NOW(), INTERVAL 10 DAY)),
(4, 5, 'demo 07 未命名', '凌晨三点的手机录音，只有一把吉他和哼唱。', NULL, 2, '/uploads/cover/demo-4.png', '/uploads/audio/demo-4.wav', 30, 960044, 31, 0, 0, 1, 0, 1, 0, 0, DATE_SUB(NOW(), INTERVAL 9 DAY)),
(5, 6, '雨落窗台的钢琴', '雨天即兴，没有谱子，一遍过。', NULL, 3, '/uploads/cover/demo-5.png', '/uploads/audio/demo-5.wav', 30, 960044, 203, 0, 3, 1, 1, 1, 0, 0, DATE_SUB(NOW(), INTERVAL 8 DAY)),
(6, 2, '城市低频', '用合成器做的一段城市底噪，适合深夜戴耳机。', NULL, 3, '/uploads/cover/demo-6.png', '/uploads/audio/demo-6.wav', 30, 960044, 57, 0, 0, 1, 0, 1, 0, 0, DATE_SUB(NOW(), INTERVAL 7 DAY)),
(7, 3, '山海之间', '写给远方的一首歌，完整编曲版本。', '越过山海之间\n风把名字吹远\n我带着你的信\n走到天亮以前', 1, '/uploads/cover/demo-7.png', '/uploads/audio/demo-7.wav', 19, 608000, 74, 0, 1, 1, 1, 1, 2, 0, DATE_SUB(NOW(), INTERVAL 6 DAY)),
(8, 6, '凌晨三点的旋律', '失眠时录的一段钢琴动机，还没想好怎么发展。', NULL, 2, '/uploads/cover/demo-8.png', '/uploads/audio/demo-8.wav', 13, 416000, 19, 0, 0, 1, 0, 1, 0, 0, DATE_SUB(NOW(), INTERVAL 5 DAY)),
(9, 5, '木吉他练习曲', '一段简单的指弹练习，录音设备很简陋。', NULL, 3, '/uploads/cover/demo-9.png', '/uploads/audio/demo-9.wav', 11, 352000, 66, 0, 0, 1, 0, 1, 0, 0, DATE_SUB(NOW(), INTERVAL 4 DAY)),
(10, 4, '归途', '写给回家的路，完整作品。', '路灯把影子拉长\n我把脚步放慢\n归途没有尽头\n只有你在前方', 1, '/uploads/cover/demo-10.png', '/uploads/audio/demo-10.wav', 20, 640000, 95, 0, 2, 1, 1, 1, 0, 0, DATE_SUB(NOW(), INTERVAL 3 DAY)),
(11, 2, '未公开的草稿', '这是一首私密作品，用于验证私密可见性与分享密钥。', NULL, 2, '/uploads/cover/demo-11.png', '/uploads/audio/demo-11.wav', 12, 384000, 0, 0, 0, 0, 0, 1, 0, 0, DATE_SUB(NOW(), INTERVAL 2 DAY));

INSERT INTO `demo_tag` (`demo_id`, `tag_id`) VALUES
(1, 1), (1, 5), (1, 6),
(2, 1), (2, 2),
(3, 10), (3, 7),
(4, 10),
(5, 3), (5, 4), (5, 6),
(6, 8), (6, 5),
(7, 2), (7, 7),
(8, 3), (8, 10),
(9, 9), (9, 4),
(10, 1), (10, 6),
(11, 10);

INSERT INTO `user_collect` (`user_id`, `demo_id`, `created_at`) VALUES
(1, 1, DATE_SUB(NOW(), INTERVAL 3 DAY)),
(1, 5, DATE_SUB(NOW(), INTERVAL 2 DAY)),
(3, 1, DATE_SUB(NOW(), INTERVAL 1 DAY)),
(4, 5, DATE_SUB(NOW(), INTERVAL 1 DAY)),
(5, 10, NOW());

-- 3 个歌单：2 公开 + 1 私密
INSERT INTO `playlist` (`playlist_id`, `user_id`, `title`, `description`, `cover_url`, `is_public`, `collect_count`, `created_at`) VALUES
(1, 2, '清晨通勤 BGM', '适合在早班车上听的几首，音量调小一点。', '/uploads/cover/playlist-1.png', 1, 1, DATE_SUB(NOW(), INTERVAL 6 DAY)),
(2, 3, '深夜写歌循环', '写不下去的时候，就循环这几首。', '/uploads/cover/playlist-2.png', 1, 0, DATE_SUB(NOW(), INTERVAL 4 DAY)),
(3, 4, '私藏草稿', '自己的草稿收纳，默认私密。', '/uploads/cover/playlist-3.png', 0, 0, DATE_SUB(NOW(), INTERVAL 2 DAY));

INSERT INTO `playlist_item` (`playlist_id`, `demo_id`, `sort`) VALUES
(1, 1, 1), (1, 6, 2), (1, 10, 3),
(2, 2, 1), (2, 5, 2), (2, 8, 3),
(3, 3, 1), (3, 10, 2);

INSERT INTO `user_collect_playlist` (`user_id`, `playlist_id`, `created_at`) VALUES
(1, 1, DATE_SUB(NOW(), INTERVAL 1 DAY));

INSERT IGNORE INTO `system_setting` (`setting_key`, `setting_value`, `description`) VALUES
('register_enabled', '1', '新用户注册开关：1开启 0关闭'),
('publish_enabled', '1', '作品发布/上传开关：1开启 0关闭'),
('interaction_enabled', '1', '全站互动开关（收藏、歌单等）：1开启 0关闭');

ALTER TABLE `user` AUTO_INCREMENT = 7;
ALTER TABLE `music_demo` AUTO_INCREMENT = 12;
ALTER TABLE `tag` AUTO_INCREMENT = 11;
ALTER TABLE `playlist` AUTO_INCREMENT = 4;
