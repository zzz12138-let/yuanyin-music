SET NAMES utf8mb4;
-- v0.12：站点维护模式与维护公告
INSERT INTO system_setting (setting_key, setting_value, description) VALUES
  ('maintenance_mode', '0', '维护模式：1 开启后仅管理员可访问'),
  ('maintenance_notice', '站点正在做一次小小的维护升级，很快回来。', '维护公告文案')
ON DUPLICATE KEY UPDATE description = VALUES(description), updated_at = CURRENT_TIMESTAMP;
