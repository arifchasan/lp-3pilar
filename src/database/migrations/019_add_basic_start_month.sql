-- Bulan mulai tiap Basic. Enrollment baru dihitung di skor setelah bulan
-- Basic-nya tiba (Basic Desember belum dihitung di bulan November).
-- Basic lama diisi dari namanya: bulan itu pada/sesudah bulan mulai LP.
ALTER TABLE basics ADD COLUMN starts_on DATE NULL AFTER name;

UPDATE basics b
JOIN lps l ON l.id = b.lp_id
JOIN (
  SELECT 'januari' AS name, 1 AS m UNION ALL SELECT 'februari', 2 UNION ALL SELECT 'maret', 3
  UNION ALL SELECT 'april', 4 UNION ALL SELECT 'mei', 5 UNION ALL SELECT 'juni', 6
  UNION ALL SELECT 'juli', 7 UNION ALL SELECT 'agustus', 8 UNION ALL SELECT 'september', 9
  UNION ALL SELECT 'oktober', 10 UNION ALL SELECT 'november', 11 UNION ALL SELECT 'desember', 12
) AS months ON LOWER(TRIM(b.name)) = months.name
SET b.starts_on = MAKEDATE(
    YEAR(COALESCE(l.start_date, b.created_at))
      + (months.m < MONTH(COALESCE(l.start_date, b.created_at))),
    1
  ) + INTERVAL (months.m - 1) MONTH
WHERE b.starts_on IS NULL;
