-- Basic = jadwal training yang diikuti orang yang sudah di-enroll (dipilih setelah
-- Form, DP, PR dan Pelunasan lengkap). Pilihan berbeda per LP.
CREATE TABLE IF NOT EXISTS basics (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  lp_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(80) NOT NULL,
  sort_order SMALLINT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_basics_lp_name (lp_id, name),
  CONSTRAINT fk_basics_lp FOREIGN KEY (lp_id) REFERENCES lps (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

ALTER TABLE enrollments
  ADD COLUMN basic_id BIGINT UNSIGNED NULL AFTER pelunasan_at,
  ADD CONSTRAINT fk_enrollments_basic FOREIGN KEY (basic_id) REFERENCES basics (id) ON DELETE SET NULL;

INSERT IGNORE INTO basics (lp_id, name, sort_order)
SELECT id, b.name, b.sort_order FROM lps
JOIN (
  SELECT 'November' AS name, 1 AS sort_order
  UNION ALL SELECT 'Desember', 2
  UNION ALL SELECT 'Januari', 3
) AS b
WHERE lps.code = '201';
