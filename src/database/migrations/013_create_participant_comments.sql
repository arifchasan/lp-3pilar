-- Percakapan per peserta di halaman Peringkat → Individu.
-- subject_user_id = peserta yang dikomentari, author_user_id = penulis.
CREATE TABLE IF NOT EXISTS participant_comments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  subject_user_id BIGINT UNSIGNED NOT NULL,
  author_user_id BIGINT UNSIGNED NOT NULL,
  body VARCHAR(1000) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_participant_comments_subject (subject_user_id, created_at),
  CONSTRAINT fk_participant_comments_subject FOREIGN KEY (subject_user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_participant_comments_author FOREIGN KEY (author_user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
