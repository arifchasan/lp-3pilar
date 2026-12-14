-- Checklist enrollment cukup satu: "Sudah konfirmasi office OK".
-- Enrollment yang Form, DP, PR dan Pelunasan-nya sudah lengkap dianggap OK.
-- Kolom lama dibiarkan agar riwayatnya tidak hilang.
ALTER TABLE enrollments ADD COLUMN office_ok_at DATETIME NULL AFTER title;

UPDATE enrollments
SET office_ok_at = GREATEST(form_at, dp_at, pr_at, pelunasan_at)
WHERE office_ok_at IS NULL
  AND form_at IS NOT NULL AND dp_at IS NOT NULL AND pr_at IS NOT NULL AND pelunasan_at IS NOT NULL;
