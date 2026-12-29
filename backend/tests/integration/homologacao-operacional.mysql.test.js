import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { configureSyntheticStock } from './stock-fixture.js';

// Este teste cria pedidos e movimentos. Execute somente no banco descartável.
if (process.env.DB_HOST !== '127.0.0.1' || !/^ki_sabor_test_[a-z0-9_]+$/.test(process.env.DB_NAME || '')) {
  throw new Error('Informe o banco MySQL isolado de teste.');
}
const { pool } = await import('../../src/db/pool.js');
const { createAssistedOrder, completeTask, releaseExpedition, confirmTableDelivery } =
  await import('../../src/services/orders.js');
const { openShift, payOrders } = await import('../../src/services/finance.js');
const dataKey = process.env.DATA_ENCRYPTION_KEY;
await configureSyntheticStock(pool);

async function product(name) {
  const [[row]] = await pool.execute('SELECT id FROM products WHERE name=?', [name]);
  assert.ok(row, name);
  return row.id;
}
async function order(items, tableNumber, idempotencyKey = randomUUID()) {
  return createAssistedOrder({ tableNumber, payload: { items }, userId: null, idempotencyKey, dataKey });
}
async function deliver(orderId) {
  const [tasks] = await pool.execute('SELECT id FROM kds_tasks WHERE order_id=? ORDER BY id', [orderId]);
  for (const task of tasks) await completeTask({ taskId: task.id, userId: null });
  await releaseExpedition({ orderId, userId: null });
  await confirmTableDelivery({ orderId, userId: null });
}
const code = expected => error => error.code === expected || error.message === expected;

test('pizza de dois sabores, borda e acompanhamento preservam quantidades e repetição', async () => {
  const [calabresa, costela, fritas, bebida] = await Promise.all(
    ['Calabresa', 'Costela', 'Fritas', 'Refrigerante lata 350 ml'].map(product));
  const [[crust]] = await pool.query('SELECT id FROM crust_options WHERE active=1 ORDER BY id LIMIT 1');
  assert.ok(crust);
  const items = [
    { flavorIds: [calabresa, costela], sizeCode: 'G', crustId: crust.id, quantity: 1 },
    { flavorIds: [fritas], sizeCode: 'G', quantity: 1 },
    { flavorIds: [bebida], sizeCode: 'G', quantity: 2 }
  ];
  const key = randomUUID();
  const first = await order(items, 30, key);
  const retry = await order(items, 30, key);
  assert.equal(retry.orderId, first.orderId);
  const [[count]] = await pool.execute('SELECT COUNT(*) n FROM order_items WHERE order_id=?', [first.orderId]);
  assert.equal(Number(count.n), 3);
  const [flavors] = await pool.execute(`SELECT f.slice_count FROM order_item_flavors f
    JOIN order_items i ON i.id=f.order_item_id WHERE i.order_id=? ORDER BY i.id,f.position`, [first.orderId]);
  assert.equal(flavors.length, 4);
  assert.ok(flavors.every(f => Number(f.slice_count) > 0));
});

test('produto indisponível não cria pedido', async () => {
  const id = await product('Mussarela');
  const [[before]] = await pool.query('SELECT COUNT(*) n FROM orders');
  await pool.execute('UPDATE products SET available=0 WHERE id=?', [id]);
  try {
    await assert.rejects(() => order([{ flavorIds: [id], sizeCode: 'G', quantity: 1 }], 31), code('PRODUCT_UNAVAILABLE'));
    const [[after]] = await pool.query('SELECT COUNT(*) n FROM orders');
    assert.equal(Number(after.n), Number(before.n));
  } finally {
    await pool.execute('UPDATE products SET available=1 WHERE id=?', [id]);
  }
});

test('envios simultâneos à mesma mesa mantêm pedidos independentes', async () => {
  const id = await product('Calabresa');
  const items = [{ flavorIds: [id], sizeCode: 'G', quantity: 1 }];
  const results = await Promise.all([order(items, 32), order(items, 32)]);
  assert.notEqual(results[0].orderId, results[1].orderId);
  const [rows] = await pool.execute('SELECT id,total_cents FROM orders WHERE id IN (?,?)', results.map(r => r.orderId));
  assert.equal(rows.length, 2);
  assert.ok(rows.every(r => Number(r.total_cents) > 0));
});

test('pagamento parcial abaixo do devido é aceito e repetição não duplica a venda', async () => {
  const id = await product('Calabresa');
  const created = await order([{ flavorIds: [id], sizeCode: 'G', quantity: 1 }], 33);
  await deliver(created.orderId);
  const [[abertos]] = await pool.query('SELECT COUNT(*) n FROM cash_shifts WHERE status=?', ['OPEN']);
  assert.equal(Number(abertos.n), 0, 'suíte deve iniciar sem turno aberto');
  const shift = await openShift({ register: 'UPPER', userId: 1, openingCents: 0, key: randomUUID() });
  const base = { register: 'UPPER', expectedShift: shift.shiftId, userId: 1,
    orderIds: [created.orderId], includeService: false };
  // Pagamento parcial abaixo do valor devido é aceito: o pedido fica DELIVERED, sem tarifa e sem baixar estoque.
  const parcial = await payOrders({ ...base, key: randomUUID(),
    parts: [{ method: 'CASH', amountCents: created.totalCents - 1 }] });
  assert.equal(parcial.quitacao, false);
  assert.equal(parcial.totalCents, created.totalCents - 1);
  const [[antes]] = await pool.execute('SELECT status FROM orders WHERE id=?', [created.orderId]);
  assert.equal(antes.status, 'DELIVERED');
  const [[saldoAlocado]] = await pool.execute('SELECT COALESCE(SUM(amount_cents),0) s FROM receipt_allocations WHERE order_id=?', [created.orderId]);
  assert.equal(Number(saldoAlocado.s), created.totalCents - 1);
  // Quitação do restante com a mesma chave: idempotente, não duplica a venda nem o recebimento.
  const request = { ...base, key: randomUUID(), parts: [{ method: 'CASH', amountCents: 1 }] };
  const primeira = await payOrders(request);
  const repeticao = await payOrders(request);
  assert.equal(primeira.receiptId, repeticao.receiptId);
  assert.equal(primeira.quitacao, true);
  const [[depois]] = await pool.execute('SELECT status FROM orders WHERE id=?', [created.orderId]);
  assert.equal(depois.status, 'FINALIZED');
  const [[alloc]] = await pool.execute('SELECT COUNT(*) n,SUM(amount_cents) total FROM receipt_allocations WHERE order_id=?', [created.orderId]);
  assert.equal(Number(alloc.n), 2);
  assert.equal(Number(alloc.total), created.totalCents);
  await assert.rejects(() => payOrders({ ...request, key: randomUUID() }), code('ORDER_NOT_PAYABLE'));
});

test('dois recebimentos concorrentes da mesma venda geram uma única alocação', async () => {
  const id = await product('Napolitana');
  const created = await order([{ flavorIds: [id], sizeCode: 'G', quantity: 1 }], 41);
  await deliver(created.orderId);
  const [[shift]] = await pool.execute("SELECT id FROM cash_shifts WHERE register_code='UPPER' AND status='OPEN'");
  assert.ok(shift);
  const base = { register: 'UPPER', expectedShift: shift.id, userId: 1, orderIds: [created.orderId],
    includeService: false, parts: [{ method: 'PIX', amountCents: created.totalCents }] };
  const results = await Promise.allSettled([
    payOrders({ ...base, key: randomUUID() }), payOrders({ ...base, key: randomUUID() })
  ]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  assert.ok(code('ORDER_NOT_PAYABLE')(results.find(r => r.status === 'rejected').reason));
  const [[allocation]] = await pool.execute(
    'SELECT COUNT(*) n,SUM(amount_cents) total FROM receipt_allocations WHERE order_id=?', [created.orderId]);
  assert.equal(Number(allocation.n), 1);
  assert.equal(Number(allocation.total), created.totalCents);
});

test.after(async () => {
  // Tear-down hermético: fecha qualquer turno UPPER deixado aberto, de modo que a
  // próxima execução da suíte sobre o mesmo banco comece sem turno aberto.
  try{await pool.execute(`UPDATE cash_shifts SET status='CLOSED',closed_at=NOW() WHERE status='OPEN' AND register_code='UPPER'`);}catch{}
  await pool.end();
});
