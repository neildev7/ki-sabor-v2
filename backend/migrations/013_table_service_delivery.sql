-- Registra quando cada item de mesa deve ser levado e evita que bebidas prontas se percam.
ALTER TABLE order_items
  ADD COLUMN service_timing ENUM('NOW','WITH_PIZZA') NOT NULL DEFAULT 'WITH_PIZZA' AFTER notes,
  ADD COLUMN service_status ENUM('WAITING','READY','DELIVERED') NOT NULL DEFAULT 'WAITING' AFTER service_timing,
  ADD COLUMN service_ready_at DATETIME NULL AFTER service_status,
  ADD COLUMN service_delivered_at DATETIME NULL AFTER service_ready_at,
  ADD COLUMN service_delivered_by BIGINT UNSIGNED NULL AFTER service_delivered_at,
  ADD CONSTRAINT fk_order_items_service_delivered_by FOREIGN KEY(service_delivered_by) REFERENCES users(id),
  ADD KEY idx_order_items_service_queue(service_status,service_timing);

-- Pedidos históricos não devem reaparecer como itens pendentes após a atualização.
UPDATE order_items oi
JOIN orders o ON o.id=oi.order_id
SET oi.service_status=CASE
  WHEN o.status IN('DELIVERED','FINALIZED') THEN 'DELIVERED'
  WHEN o.status='RELEASED' THEN 'READY'
  ELSE 'WAITING'
END,
oi.service_ready_at=CASE WHEN o.status IN('RELEASED','DELIVERED','FINALIZED') THEN COALESCE(o.released_at,o.delivered_at,o.finalized_at,o.created_at) ELSE NULL END,
oi.service_delivered_at=CASE WHEN o.status IN('DELIVERED','FINALIZED') THEN COALESCE(o.delivered_at,o.finalized_at,o.created_at) ELSE NULL END;
