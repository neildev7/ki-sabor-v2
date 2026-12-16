ALTER TABLE products
  ADD COLUMN half_half_enabled TINYINT(1) NOT NULL DEFAULT 0 AFTER kind;

UPDATE products
SET half_half_enabled=1
WHERE station='PIZZAIOLO' AND LOWER(category) LIKE '%pizza%';
