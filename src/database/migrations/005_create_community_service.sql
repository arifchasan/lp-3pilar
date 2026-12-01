-- CS = Community Service. Target total 13 jam, diisi per minggu.
CREATE TABLE IF NOT EXISTS cs_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  hours DECIMAL(5, 2) NOT NULL,
  week_start DATE NOT NULL,
  note VARCHAR(500) NULL,
  source ENUM('manual', 'ai') NOT NULL DEFAULT 'manual',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_cs_logs_user_week (user_id, week_start),
  CONSTRAINT fk_cs_logs_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT chk_cs_logs_hours CHECK (hours > 0 AND hours <= 168)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
