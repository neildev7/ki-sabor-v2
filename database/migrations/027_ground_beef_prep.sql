-- Também reconhece os nomes explícitos de carne moída em catálogos existentes.
UPDATE products SET requires_prep=1
WHERE station='PIZZAIOLO' AND category='Pizzas salgadas'
  AND name IN ('Carne Moída','Carne Moida');
