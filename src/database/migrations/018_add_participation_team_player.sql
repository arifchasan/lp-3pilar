-- Nilai yang diisi peserta sendiri (0-100%): partisipasi dan team player.
-- Keduanya masuk skor pencapaian bersama nilai PPG dan Enrollment.
ALTER TABLE users
  ADD COLUMN participation_pct DECIMAL(5, 2) NULL AFTER ls_target_books,
  ADD COLUMN team_player_pct DECIMAL(5, 2) NULL AFTER participation_pct;
