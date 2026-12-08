-- Password yang direset koordinator (lewat /dapur-lp201) wajib diganti
-- peserta saat masuk berikutnya.
ALTER TABLE users
  ADD COLUMN must_change_password TINYINT(1) NOT NULL DEFAULT 0 AFTER password_hash;
