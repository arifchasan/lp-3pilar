-- BMI measurements, owned by a user
CREATE TABLE IF NOT EXISTS measurements (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  weight_kg DECIMAL(5, 2) NOT NULL,
  height_cm DECIMAL(5, 2) NOT NULL,
  bmi DECIMAL(5, 2) NOT NULL,
  category ENUM('underweight', 'normal', 'overweight', 'obese') NOT NULL,
  notes VARCHAR(500) NULL,
  measured_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_measurements_user_measured (user_id, measured_at),
  KEY idx_measurements_user_bmi (user_id, bmi),
  KEY idx_measurements_measured_at (measured_at),
  CONSTRAINT fk_measurements_user FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT chk_measurements_weight CHECK (weight_kg >= 20 AND weight_kg <= 400),
  CONSTRAINT chk_measurements_height CHECK (height_cm >= 80 AND height_cm <= 260),
  CONSTRAINT chk_measurements_bmi CHECK (bmi > 0 AND bmi < 100)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
