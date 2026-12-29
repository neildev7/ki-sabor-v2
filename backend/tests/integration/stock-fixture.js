// Catálogo sintético com decisão explícita de não controlar consumo.
// Nunca executar contra o banco da operação.
export async function configureSyntheticStock(pool) {
 if(process.env.DB_HOST!=='127.0.0.1'||!/^ki_sabor_test_[a-z0-9_]+$/.test(process.env.DB_NAME||''))
  throw Error('Informe o banco MySQL isolado de teste.');
 await pool.query(`INSERT INTO stock_recipes(product_id,size_code)
  SELECT p.id,s.code FROM products p CROSS JOIN global_sizes s
  WHERE s.active=1 AND (p.station='PIZZAIOLO' OR s.code='G')
  AND NOT EXISTS(SELECT 1 FROM stock_recipes r WHERE r.product_id=p.id AND r.size_code=s.code)`);
}
