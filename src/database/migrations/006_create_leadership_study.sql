-- LS = Leadership Study. Satu buku aktif; jika selesai, boleh mulai buku baru.
CREATE TABLE IF NOT EXISTS ls_books (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(200) NOT NULL,
  total_pages INT UNSIGNED NOT NULL,
  pages_read INT UNSIGNED NOT NULL DEFAULT 0,
  finished_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ls_books_user (user_id, finished_at),
  CONSTRAINT fk_ls_books_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT chk_ls_books_pages CHECK (total_pages > 0 AND pages_read <= total_pages)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ls_reading_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  book_id BIGINT UNSIGNED NOT NULL,
  pages_read INT UNSIGNED NOT NULL,
  source ENUM('manual', 'ai') NOT NULL DEFAULT 'manual',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ls_reading_logs_book (book_id, created_at),
  CONSTRAINT fk_ls_reading_logs_book FOREIGN KEY (book_id) REFERENCES ls_books (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
