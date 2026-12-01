-- Password per peserta (scrypt). NULL = peserta lama yang belum membuat
-- password; mereka diminta membuatnya saat masuk berikutnya.
ALTER TABLE users
  ADD COLUMN password_hash VARCHAR(255) NULL AFTER name;
