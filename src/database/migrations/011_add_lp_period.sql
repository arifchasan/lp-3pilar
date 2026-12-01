-- Periode program per LP, dipakai untuk menghitung persentase yang
-- "seharusnya sudah dicapai" hari ini (linear dari start_date ke end_date).
ALTER TABLE lps
  ADD COLUMN start_date DATE NULL AFTER code,
  ADD COLUMN end_date DATE NULL AFTER start_date;
