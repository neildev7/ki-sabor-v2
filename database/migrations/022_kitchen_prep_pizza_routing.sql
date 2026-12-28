-- Pizzas listed here need kitchen preparation before the pizzaiolo starts.
UPDATE products SET requires_prep=0
WHERE station='PIZZAIOLO' AND category IN ('Pizzas salgadas','Pizzas doces');

UPDATE products SET requires_prep=1
WHERE station='PIZZAIOLO' AND category='Pizzas salgadas' AND name IN (
  'Costela','Escondidinho de Costela','Carne Seca','Escondidinho de Carne Seca',
  'Escarola','Bacalhau','Atum','Ki-Sabor','Flately','Berinjela','Pizza de Batata Frita'
);

UPDATE products SET station='KITCHEN',requires_prep=0
WHERE category IN ('Combos','Porções');
