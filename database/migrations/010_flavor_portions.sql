-- Cada tamanho possui uma quantidade configurável de fatias.
-- Valor padrão de 8 apenas para compatibilidade até ajuste pelo estabelecimento.
ALTER TABLE global_sizes ADD COLUMN slices_count TINYINT UNSIGNED NOT NULL DEFAULT 8 AFTER extra_cents;
-- A divisão é registrada por sabor, sem alterar sabores ou preços do cardápio.
ALTER TABLE order_item_flavors ADD COLUMN slice_count TINYINT UNSIGNED NULL AFTER position;
