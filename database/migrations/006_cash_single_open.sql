ALTER TABLE cash_shifts
  ADD COLUMN open_guard TINYINT GENERATED ALWAYS AS (CASE WHEN status='OPEN' THEN 1 ELSE NULL END) STORED,
  ADD UNIQUE KEY uq_cash_single_open (open_guard);
