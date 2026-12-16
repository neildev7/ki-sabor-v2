-- O preço do produto é o da grande. O desconto é por pizza, antes da borda.
ALTER TABLE global_sizes ADD COLUMN discount_cents INT UNSIGNED NOT NULL DEFAULT 0 AFTER extra_cents;
INSERT INTO global_sizes(code,name,extra_cents,discount_cents,slices_count,sort_order,active)
VALUES ('G','Grande',0,0,8,1,1),('M','Média',0,500,6,2,1),('B','Brotinho',0,1000,4,3,1)
ON DUPLICATE KEY UPDATE name=VALUES(name),extra_cents=VALUES(extra_cents),discount_cents=VALUES(discount_cents),
slices_count=VALUES(slices_count),sort_order=VALUES(sort_order),active=1;
