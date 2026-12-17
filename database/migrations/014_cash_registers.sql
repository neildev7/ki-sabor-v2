-- A coluna gerada open_guard continua garantindo exclusividade, agora por posto.
ALTER TABLE cash_shifts
  ADD COLUMN register_code ENUM('LOWER','UPPER','FRONT','LEGACY') NOT NULL DEFAULT 'LEGACY',
  ADD INDEX ix_cash_register_history (register_code,opened_at),
  MODIFY COLUMN open_guard TINYINT GENERATED ALWAYS AS (
    CASE WHEN status='OPEN' THEN CASE register_code WHEN 'UPPER' THEN 2 WHEN 'FRONT' THEN 3 ELSE 1 END ELSE NULL END
  ) STORED;
-- Histórico encerrado permanece identificado como caixa único anterior.
UPDATE cash_shifts SET register_code='LOWER' WHERE register_code='LEGACY' AND status='OPEN';
