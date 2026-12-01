-- PPG = Personal Professional Goals. Maksimal 3 PPG aktif per user.
-- metric_type:
--   percent  : nilai 0-100 diisi langsung
--   increase : nilai naik dari start_value ke target_value (mis. bab buku 0 -> 18)
--   decrease : nilai turun dari start_value ke target_value (mis. berat 78 -> 68)
-- Progres = (current - start) / (target - start), dibatasi 0..100%.
CREATE TABLE IF NOT EXISTS ppgs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(160) NOT NULL,
  metric_type ENUM('percent', 'increase', 'decrease') NOT NULL,
  unit VARCHAR(30) NULL,
  start_value DECIMAL(12, 2) NOT NULL DEFAULT 0,
  target_value DECIMAL(12, 2) NOT NULL DEFAULT 100,
  current_value DECIMAL(12, 2) NOT NULL DEFAULT 0,
  achieved_at DATETIME NULL,
  archived_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ppgs_user_active (user_id, archived_at),
  CONSTRAINT fk_ppgs_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ppg_updates (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  ppg_id BIGINT UNSIGNED NOT NULL,
  value DECIMAL(12, 2) NOT NULL,
  note VARCHAR(500) NULL,
  source ENUM('manual', 'ai') NOT NULL DEFAULT 'manual',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ppg_updates_ppg (ppg_id, created_at),
  CONSTRAINT fk_ppg_updates_ppg FOREIGN KEY (ppg_id) REFERENCES ppgs (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
