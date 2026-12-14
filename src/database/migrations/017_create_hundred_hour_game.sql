-- 100 Hours Game: target per SG (bisa diubah anggota SG), isian tiap akun
-- (action step, IPS, enrollment) dan ceklis bersama per SG (foto buddy,
-- foto SG, jingle). Hitungan kumulatif sampai deadline (Kamis 19.00 WIB).
CREATE TABLE IF NOT EXISTS game_sg_targets (
  sg_id BIGINT UNSIGNED NOT NULL,
  action_steps INT UNSIGNED NOT NULL DEFAULT 0,
  ips INT UNSIGNED NOT NULL DEFAULT 0,
  enrollments INT UNSIGNED NOT NULL DEFAULT 0,
  buddy_photos INT UNSIGNED NOT NULL DEFAULT 0,
  sg_photos INT UNSIGNED NOT NULL DEFAULT 0,
  jingles INT UNSIGNED NOT NULL DEFAULT 0,
  updated_by BIGINT UNSIGNED NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (sg_id),
  CONSTRAINT fk_game_targets_sg FOREIGN KEY (sg_id) REFERENCES small_groups (id) ON DELETE CASCADE,
  CONSTRAINT fk_game_targets_user FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS game_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  kind ENUM('action', 'ips', 'enroll') NOT NULL,
  title VARCHAR(160) NOT NULL,
  done_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_game_items_user (user_id, kind),
  CONSTRAINT fk_game_items_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- Satu baris = satu kotak yang sudah dicentang (slot 1..target).
CREATE TABLE IF NOT EXISTS game_sg_checks (
  sg_id BIGINT UNSIGNED NOT NULL,
  kind ENUM('buddy', 'sg_photo', 'jingle') NOT NULL,
  slot TINYINT UNSIGNED NOT NULL,
  done_by BIGINT UNSIGNED NULL,
  done_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (sg_id, kind, slot),
  CONSTRAINT fk_game_checks_sg FOREIGN KEY (sg_id) REFERENCES small_groups (id) ON DELETE CASCADE,
  CONSTRAINT fk_game_checks_user FOREIGN KEY (done_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- Target awal LP 201 (id SG 1-4).
INSERT IGNORE INTO game_sg_targets (sg_id, action_steps, ips, enrollments, buddy_photos, sg_photos, jingles)
SELECT sg.id, t.a, t.i, t.e, t.b, t.p, t.j
FROM small_groups sg
JOIN (
  SELECT 1 AS id, 70 AS a, 8 AS i, 2 AS e, 3 AS b, 1 AS p, 1 AS j
  UNION ALL SELECT 2, 117, 7, 2, 3, 1, 1
  UNION ALL SELECT 3, 67, 7, 2, 3, 1, 1
  UNION ALL SELECT 4, 102, 8, 2, 4, 1, 1
) AS t ON t.id = sg.id;
