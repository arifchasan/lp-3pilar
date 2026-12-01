-- Riwayat input asisten AI (teks / suara) dan aksi yang dihasilkan.
CREATE TABLE IF NOT EXISTS assistant_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  input_text VARCHAR(1000) NOT NULL,
  engine VARCHAR(40) NOT NULL,
  actions_json MEDIUMTEXT NULL,
  applied_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_assistant_logs_user (user_id, created_at),
  CONSTRAINT fk_assistant_logs_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
