import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { reconcileOrderStock } from '../../src/services/stockReconciliation.js';
import { configureSyntheticStock } from './stock-fixture.js';

// Critério de aceitação. A implementação atual pode falhar neste cenário.
if (process.env.DB_HOST !== '127.0.0.1' || !/^ki_sabor_test_[a-z0-9_]+$/.test(process.env.DB_NAME || '')) {
  throw new Error('Informe o banco MySQL isolado de teste.');
}
const { pool } = await import('../../src/db/pool.js');
const { createAssistedOrder, completeTask, releaseExpedition, confirmTableDelivery } =
  await import('../../src/services/orders.js');
const { openShift, payOrders } = await import('../../src/services/finance.js');
await configureSyntheticStock(pool);

async function delivered(productId, tableNumber) {
  const order = await createAssistedOrder({ tableNumber,
    payload: { items: [{ flavorIds: [productId], sizeCode: 'G', quantity: 1 }] },
    userId: null, idempotencyKey: randomUUID(), dataKey: process.env.DATA_ENCRYPTION_KEY });
  const [tasks] = await pool.execute('SELECT id FROM kds_tasks WHERE order_id=? ORDER BY id', [order.orderId]);
  for (const task of tasks) await completeTask({ taskId: task.id, userId: null });
  await releaseExpedition({ orderId: order.orderId, userId: null });
  await confirmTableDelivery({ orderId: order.orderId, userId: null });
  return order;
}
async function paymentFor(order) {
  const [[open]] = await pool.execute("SELECT id FROM cash_shifts WHERE register_code='UPPER' AND status='OPEN'");
  const shiftId = open?.id || (await openShift({ register: 'UPPER', userId: 1,
    openingCents: 0, key: randomUUID() })).shiftId;
  return { register: 'UPPER', expectedShift: shiftId, userId: 1, orderIds: [order.orderId],
    parts: [{ method: 'PIX', amountCents: order.totalCents }], includeService: false, key: randomUUID() };
}
test('venda com receita sem saldo não deve tornar o estoque negativo', async () => {
  const [[product]] = await pool.execute("SELECT id FROM products WHERE name='Mussarela'");
  assert.ok(product);
  const [ingredient] = await pool.execute(
    "INSERT INTO stock_ingredients(name,unit,minimum_milli) VALUES(?,'G',0)", ['Sem saldo ' + randomUUID()]);
  const [recipe] = await pool.execute(
    "INSERT INTO stock_recipes(product_id,size_code) VALUES(?,'G')", [product.id]);
  await pool.execute('INSERT INTO stock_recipe_lines(recipe_id,ingredient_id,quantity_milli) VALUES(?,?,?)',
    [recipe.insertId, ingredient.insertId, 100000]);
  const order = await createAssistedOrder({ tableNumber: 40,
    payload: { items: [{ flavorIds: [product.id], sizeCode: 'G', quantity: 1 }] },
    userId: null, idempotencyKey: randomUUID(), dataKey: process.env.DATA_ENCRYPTION_KEY });
  const [tasks] = await pool.execute('SELECT id FROM kds_tasks WHERE order_id=? ORDER BY id', [order.orderId]);
  for (const task of tasks) await completeTask({ taskId: task.id, userId: null });
  await releaseExpedition({ orderId: order.orderId, userId: null });
  await confirmTableDelivery({ orderId: order.orderId, userId: null });
  const [[open]] = await pool.execute("SELECT id FROM cash_shifts WHERE register_code='UPPER' AND status='OPEN'");
  const shiftId = open?.id || (await openShift({ register: 'UPPER', userId: 1,
    openingCents: 0, key: randomUUID() })).shiftId;
  const payment = { register: 'UPPER', expectedShift: shiftId, userId: 1, orderIds: [order.orderId],
    parts: [{ method: 'PIX', amountCents: order.totalCents }], includeService: false, key: randomUUID() };
  await assert.rejects(() => payOrders(payment), error => error.code === 'INSUFFICIENT_STOCK');
  const [[state]] = await pool.execute('SELECT status FROM orders WHERE id=?', [order.orderId]);
  assert.equal(state.status, 'DELIVERED');
  const [[allocation]] = await pool.execute('SELECT COUNT(*) n FROM receipt_allocations WHERE order_id=?', [order.orderId]);
  assert.equal(Number(allocation.n), 0);
  await pool.execute("INSERT INTO stock_movements(ingredient_id,quantity_milli,kind,reason) VALUES(?,100000,'ENTRY','Reposição de teste')",
    [ingredient.insertId]);
  await payOrders(payment);
  const [[balance]] = await pool.execute(
    'SELECT COALESCE(SUM(quantity_milli),0) balance FROM stock_movements WHERE ingredient_id=?', [ingredient.insertId]);
  assert.equal(Number(balance.balance), 0);
});

test('ficha ausente impede finalização e não cria recebimento', async () => {
  const [[product]] = await pool.execute("SELECT id FROM products WHERE name='Napolitana'");
  await pool.execute(`DELETE r FROM stock_recipes r LEFT JOIN stock_recipe_lines l ON l.recipe_id=r.id
    WHERE r.product_id=? AND r.size_code='G' AND l.recipe_id IS NULL`, [product.id]);
  try {
    const order = await delivered(product.id, 42);
    const payment = await paymentFor(order);
    await assert.rejects(() => payOrders(payment), error => error.code === 'STOCK_RECIPE_MISSING');
    const [[state]] = await pool.execute('SELECT status FROM orders WHERE id=?', [order.orderId]);
    const [[alloc]] = await pool.execute('SELECT COUNT(*) n FROM receipt_allocations WHERE order_id=?', [order.orderId]);
    assert.equal(state.status, 'DELIVERED');
    assert.equal(Number(alloc.n), 0);
  } finally {
    await configureSyntheticStock(pool);
  }
});

test('vendas simultâneas disputam o último saldo sem consumo duplicado', async () => {
  const [[product]] = await pool.execute("SELECT id FROM products WHERE name='Calabresa'");
  const [ingredient] = await pool.execute(
    "INSERT INTO stock_ingredients(name,unit,minimum_milli) VALUES(?,'G',0)", ['Concorrência ' + randomUUID()]);
  const [recipe] = await pool.execute("INSERT INTO stock_recipes(product_id,size_code) VALUES(?,'G')", [product.id]);
  await pool.execute('INSERT INTO stock_recipe_lines(recipe_id,ingredient_id,quantity_milli) VALUES(?,?,100000)',
    [recipe.insertId, ingredient.insertId]);
  await pool.execute("INSERT INTO stock_movements(ingredient_id,quantity_milli,kind,reason) VALUES(?,100000,'ENTRY','Entrada de teste')",
    [ingredient.insertId]);
  const first = await delivered(product.id, 43);
  const second = await delivered(product.id, 44);
  const payments = await Promise.all([paymentFor(first), paymentFor(second)]);
  const results = await Promise.allSettled(payments.map(p => payOrders(p)));
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal(results.find(r => r.status === 'rejected').reason.code, 'INSUFFICIENT_STOCK');
  const [[balance]] = await pool.execute(
    'SELECT SUM(quantity_milli) balance FROM stock_movements WHERE ingredient_id=?', [ingredient.insertId]);
  assert.equal(Number(balance.balance), 0);
});

test('conciliação exige prévia atual e preserva pedidos pagos', async () => {
  const [[product]] = await pool.execute("SELECT id FROM products WHERE name='Napolitana'");
  await pool.execute(`DELETE r FROM stock_recipes r LEFT JOIN stock_recipe_lines l ON l.recipe_id=r.id
    WHERE r.product_id=? AND r.size_code='G' AND l.recipe_id IS NULL`, [product.id]);
  const order = await delivered(product.id, 42);
  const missing = await reconcileOrderStock({orderId: order.orderId});
  assert.equal(missing.missing, 1);
  const [ingredient] = await pool.execute(
    "INSERT INTO stock_ingredients(name,unit,minimum_milli) VALUES(?,'G',0)", ['Conciliação ' + randomUUID()]);
  const [recipe] = await pool.execute("INSERT INTO stock_recipes(product_id,size_code) VALUES(?,'G')", [product.id]);
  await pool.execute('INSERT INTO stock_recipe_lines(recipe_id,ingredient_id,quantity_milli) VALUES(?,?,100000)',
    [recipe.insertId, ingredient.insertId]);
  await pool.execute("INSERT INTO stock_movements(ingredient_id,quantity_milli,kind,reason) VALUES(?,100000,'ENTRY','Entrada de teste')",
    [ingredient.insertId]);
  await assert.rejects(() => reconcileOrderStock({orderId:order.orderId,apply:true,
    expectedDigest:missing.digest,operatorId:1,reason:'Conferência de teste'}), e=>e.code==='INVALID_INPUT');
  const preview = await reconcileOrderStock({orderId:order.orderId});
  assert.equal(preview.missing, 0);
  const applied = await reconcileOrderStock({orderId:order.orderId,apply:true,
    expectedDigest:preview.digest,operatorId:1,reason:'Conferência de teste'});
  assert.equal(applied.applied, true);
  await payOrders(await paymentFor(order));
  await assert.rejects(() => reconcileOrderStock({orderId:order.orderId}), e=>e.code==='ORDER_NOT_PAYABLE');
  const [[balance]] = await pool.execute('SELECT SUM(quantity_milli) balance FROM stock_movements WHERE ingredient_id=?', [ingredient.insertId]);
  assert.equal(Number(balance.balance), 0);
});

test.after(async () => { await pool.end(); });
