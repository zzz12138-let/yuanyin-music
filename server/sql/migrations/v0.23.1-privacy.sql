-- v0.23.1 隐私补位：注销后允许清空手机号，避免唯一索引占位与个人信息残留。
-- 只能执行一次；执行前请完整备份。
ALTER TABLE `user`
  MODIFY COLUMN `phone` VARCHAR(20) NULL DEFAULT NULL COMMENT '手机号，注销后清空';
