-- v0.25 可重复初始化：仅建表与补索引；字段迁移请使用 v0.25.sql。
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
  PRIMARY KEY (id), UNIQUE KEY uk_demo_version (demo_id, version_no), KEY idx_demo_versions_created (demo_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS creator_guestbook (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, owner_id INT UNSIGNED NOT NULL, author_id INT UNSIGNED NOT NULL,
  content VARCHAR(400) NOT NULL, is_pinned TINYINT NOT NULL DEFAULT 0, status TINYINT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (id), KEY idx_guestbook_owner_created (owner_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS collection_notes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, user_id INT UNSIGNED NOT NULL, demo_id INT UNSIGNED NOT NULL,
  content VARCHAR(1000) NOT NULL, detached_at DATETIME NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id), UNIQUE KEY uk_user_demo_note (user_id, demo_id), KEY idx_note_detached (detached_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS challenges (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, title VARCHAR(100) NOT NULL, intro VARCHAR(1000) NOT NULL,
  tag_id INT UNSIGNED NOT NULL, start_at DATETIME NOT NULL, end_at DATETIME NOT NULL, status TINYINT NOT NULL DEFAULT 0,
  created_by INT UNSIGNED NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id), KEY idx_challenge_status_time (status, start_at, end_at), KEY idx_challenge_tag (tag_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS challenge_entries (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, challenge_id BIGINT UNSIGNED NOT NULL, demo_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL, is_featured TINYINT NOT NULL DEFAULT 0, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id), UNIQUE KEY uk_challenge_demo (challenge_id, demo_id), KEY idx_challenge_entries_time (challenge_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS demo_journals (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, demo_id INT UNSIGNED NOT NULL, content TEXT NOT NULL,
  images VARCHAR(1000) NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id), UNIQUE KEY uk_demo_journal (demo_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS feature_metrics_daily (
  metric_date DATE NOT NULL, metric_key VARCHAR(50) NOT NULL, count INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (metric_date, metric_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
