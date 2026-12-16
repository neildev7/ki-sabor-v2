-- Amplia as estações de produção sem alterar pedidos ou produtos existentes.
-- O Bar só receberá itens quando um gerente configurar um produto nessa estação.
ALTER TABLE users
  MODIFY COLUMN role ENUM('MANAGER','CASHIER','KITCHEN','PIZZAIOLO','BAR','EXPEDITION','WAITER','DELIVERY','COURIER') NOT NULL;

ALTER TABLE products
  MODIFY COLUMN station ENUM('KITCHEN','PIZZAIOLO','BAR') NOT NULL DEFAULT 'PIZZAIOLO';

ALTER TABLE kds_tasks
  MODIFY COLUMN station ENUM('KITCHEN','PIZZAIOLO','BAR') NOT NULL;

ALTER TABLE device_heartbeats
  MODIFY COLUMN device_type ENUM('KITCHEN','PIZZAIOLO','BAR','EXPEDITION','PDV','WAITER','DELIVERY','COURIER') NOT NULL;
