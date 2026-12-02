-- Nilai PPG bisa sampai triliunan (mis. omzet dalam rupiah).
-- DECIMAL(12, 2) hanya muat ~10 miliar; DECIMAL(18, 2) muat ~9.999 triliun x 1.000.
ALTER TABLE ppgs
  MODIFY start_value DECIMAL(18, 2) NOT NULL DEFAULT 0,
  MODIFY target_value DECIMAL(18, 2) NOT NULL DEFAULT 100,
  MODIFY current_value DECIMAL(18, 2) NOT NULL DEFAULT 0;
ALTER TABLE ppg_updates MODIFY value DECIMAL(18, 2) NOT NULL;
