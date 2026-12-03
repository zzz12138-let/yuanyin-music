-- v0.25：版本记录、留言板、合集备注、挑战、手记、聚合与远期预留
-- 仅新增表/字段/索引，不修改既有字段语义。
ALTER TABLE `user`
  ADD COLUMN guestbook_enabled TINYINT NOT NULL DEFAULT 1 AFTER allow_quiz,
  ADD COLUMN user_level TINYINT NOT NULL DEFAULT 0 AFTER guestbook_enabled;

ALTER TABLE music_demo
  ADD COLUMN current_version INT NOT NULL DEFAULT 1 AFTER edit_count;

CREATE TABLE IF NOT EXISTS demo_versions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  demo_id INT UNSIGNED NOT NULL,
  version_no INT NOT NULL,
  audio_url VARCHAR(255) NOT NULL,
  file_size INT UNSIGNED NOT NULL DEFAULT 0,
  duration_sec INT UNSIGNED NOT NULL DEFAULT 0,
  change_note VARCHAR(200) NULL,
  is_deleted TINYINT NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_demo_version (demo_id, version_no),
  KEY idx_demo_versions_created (demo_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='作品版本记录';

CREATE TABLE IF NOT EXISTS creator_guestbook (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  owner_id INT UNSIGNED NOT NULL,
  author_id INT UNSIGNED NOT NULL,
  content VARCHAR(400) NOT NULL,
  is_pinned TINYINT NOT NULL DEFAULT 0,
  status TINYINT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_guestbook_owner_created (owner_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='创作者留言板';

CREATE TABLE IF NOT EXISTS collection_notes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NOT NULL,
  demo_id INT UNSIGNED NOT NULL,
  content VARCHAR(1000) NOT NULL,
  detached_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_user_demo_note (user_id, demo_id),
  KEY idx_note_detached (detached_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='收藏备注';

CREATE TABLE IF NOT EXISTS challenges (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  title VARCHAR(100) NOT NULL,
  intro VARCHAR(1000) NOT NULL,
  tag_id INT UNSIGNED NOT NULL,
  start_at DATETIME NOT NULL,
  end_at DATETIME NOT NULL,
  status TINYINT NOT NULL DEFAULT 0,
  created_by INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_challenge_status_time (status, start_at, end_at),
  KEY idx_challenge_tag (tag_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='主题创作挑战';

CREATE TABLE IF NOT EXISTS challenge_entries (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  challenge_id BIGINT UNSIGNED NOT NULL,
  demo_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  is_featured TINYINT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_challenge_demo (challenge_id, demo_id),
  KEY idx_challenge_entries_time (challenge_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='挑战投稿';

CREATE TABLE IF NOT EXISTS demo_journals (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  demo_id INT UNSIGNED NOT NULL,
  content TEXT NOT NULL,
  images VARCHAR(1000) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_demo_journal (demo_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='创作手记';

CREATE TABLE IF NOT EXISTS feature_metrics_daily (
  metric_date DATE NOT NULL,
  metric_key VARCHAR(50) NOT NULL,
  count INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (metric_date, metric_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='系统级功能计数';

CREATE TABLE IF NOT EXISTS group_admins (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  community_id INT UNSIGNED NULL,
  user_id INT UNSIGNED NULL,
  role TINYINT NULL,
  created_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_group_admins_community (community_id),
  KEY idx_group_admins_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='预留：社群多级管理员';

CREATE TABLE IF NOT EXISTS user_levels (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NULL,
  level TINYINT NULL,
  created_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_user_levels_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='预留：创作者等级';

CREATE TABLE IF NOT EXISTS demo_like_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NULL,
  demo_id INT UNSIGNED NULL,
  created_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_demo_like_logs_demo (demo_id),
  KEY idx_demo_like_logs_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='预留：点赞明细';

CREATE TABLE IF NOT EXISTS collab_drafts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  owner_id INT UNSIGNED NULL,
  title VARCHAR(100) NULL,
  content MEDIUMTEXT NULL,
  status TINYINT NULL,
  created_at DATETIME NULL,
  updated_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_collab_drafts_owner (owner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='预留：协作草稿';

CREATE INDEX idx_demo_tags_tag_created ON demo_tag (tag_id, created_at);
