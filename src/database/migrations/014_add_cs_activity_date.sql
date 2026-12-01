-- Tanggal kegiatan CS yang sebenarnya. week_start tetap dipakai untuk
-- mengelompokkan per minggu (Senin–Minggu); catatan lama memakai week_start.
ALTER TABLE cs_logs ADD COLUMN activity_date DATE NULL AFTER hours;
UPDATE cs_logs SET activity_date = week_start WHERE activity_date IS NULL;
ALTER TABLE cs_logs MODIFY activity_date DATE NOT NULL;
