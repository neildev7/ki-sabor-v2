-- Preferência vinculada à comanda em aberto. Não passa para o próximo cliente.
ALTER TABLE orders ADD COLUMN service_declined TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE receipts ADD COLUMN service_cents INT UNSIGNED NOT NULL DEFAULT 0;
