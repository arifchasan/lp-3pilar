-- Users and access control
CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(191) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('user', 'admin') NOT NULL DEFAULT 'user',
  height_cm DECIMAL(5, 2) NULL,
  target_weight_kg DECIMAL(5, 2) NULL,
  birth_date DATE NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_role_active (role, is_active),
  KEY idx_users_created_at (created_at),
  CONSTRAINT chk_users_height CHECK (height_cm IS NULL OR (height_cm >= 80 AND height_cm <= 260)),
  CONSTRAINT chk_users_target_weight CHECK (
    target_weight_kg IS NULL OR (target_weight_kg >= 20 AND target_weight_kg <= 400)
  )
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
