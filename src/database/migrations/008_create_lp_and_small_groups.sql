-- LP (angkatan Leadership Program, mis. 201) dan SG (Small Group) di dalamnya.
CREATE TABLE IF NOT EXISTS lps (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code VARCHAR(20) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_lps_code (code)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS small_groups (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  lp_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(80) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_small_groups_lp_name (lp_id, name),
  CONSTRAINT fk_small_groups_lp FOREIGN KEY (lp_id) REFERENCES lps (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

ALTER TABLE users
  ADD COLUMN lp_id BIGINT UNSIGNED NULL AFTER name,
  ADD COLUMN sg_id BIGINT UNSIGNED NULL AFTER lp_id,
  ADD KEY idx_users_lp_sg (lp_id, sg_id),
  ADD CONSTRAINT fk_users_lp FOREIGN KEY (lp_id) REFERENCES lps (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_users_sg FOREIGN KEY (sg_id) REFERENCES small_groups (id) ON DELETE SET NULL;

INSERT IGNORE INTO lps (code) VALUES ('201');
INSERT IGNORE INTO small_groups (lp_id, name)
SELECT id, sg.name FROM lps
JOIN (
  SELECT 'Avengers' AS name UNION ALL SELECT 'Amore Armor' UNION ALL SELECT 'Garuda' UNION ALL SELECT 'Wolf'
) AS sg
WHERE lps.code = '201';
