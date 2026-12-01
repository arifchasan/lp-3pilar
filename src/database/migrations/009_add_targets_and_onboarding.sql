-- Target yang diisi di wizard onboarding.
--   enroll_target   : jumlah orang yang ditargetkan untuk di-enroll
--   ls_target_books : jumlah buku Leadership Study yang ditargetkan
--   onboarded_at    : kapan wizard selesai (NULL = wizard wajib dijalankan)
ALTER TABLE users
  ADD COLUMN enroll_target SMALLINT UNSIGNED NULL AFTER sg_id,
  ADD COLUMN ls_target_books SMALLINT UNSIGNED NULL AFTER enroll_target,
  ADD COLUMN onboarded_at DATETIME NULL AFTER ls_target_books;

-- Peserta yang sudah ada sebelum wizard tidak dipaksa mengulang dari awal.
UPDATE users SET onboarded_at = UTC_TIMESTAMP() WHERE onboarded_at IS NULL;
