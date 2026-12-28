import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

// Critério de aceitação. A implementação atual pode falhar neste cenário.
if (process.env.DB_HOST !== '127.0.0.1' || !/^ki_sabor_test_[a-z0-9_]+$/.test(process.env.DB_NAME || '')) {
  throw new Error('Informe o banco MySQL isolado de teste.');
}
const { pool } = await import('../../src/db/pool.js');
const { createAssistedOrder, completeTask, releaseExpedition, confirmTableDelivery } =
  await import('../../src/services/orders.js');
const { openShift, payOrders } = await import('../../src/services/finance.js');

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
test.after(async () => { await pool.end(); });
