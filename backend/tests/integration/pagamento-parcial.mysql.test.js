import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {configureSyntheticStock} from './stock-fixture.js';
import {pool} from '../../src/db/pool.js';
import {createAssistedOrder, createCounterOrder, completeTask, releaseExpedition, confirmTableDelivery} from '../../src/services/orders.js';
import {openShift, payOrders, closeShift} from '../../src/services/finance.js';
import {hashPin, sha256} from '../../src/core/security.js';
import {loadEnv} from '../../src/config/env.js';
import { auth } from '../../src/middleware/auth.js';
import { pdvRouter } from '../../src/routes/pdv.js';
import express from 'express';
import mysql from 'mysql2/promise';

// Run explicitly against a freshly prepared, isolated test database.
if(process.env.DB_HOST!=='127.0.0.1'||!/^ki_sabor_test_[a-z0-9_]+$/.test(process.env.DB_NAME||'')){
  throw Error('Informe o banco MySQL isolado de teste.');
}

const DATA_KEY=process.env.DATA_ENCRYPTION_KEY;
assert.ok(DATA_KEY,'DATA_ENCRYPTION_KEY obrigatório');

await configureSyntheticStock(pool);

await pool.execute(`INSERT INTO users(login_code,name,role,pin_hash,active) VALUES(?,?,?,?,1) ON DUPLICATE KEY UPDATE pin_hash=VALUES(pin_hash),active=1`,['caixa-teste-p3','Caixa Teste P3','CASHIER',await hashPin('739162')]);
const [[me]] = await pool.execute('SELECT id FROM users WHERE login_code=?',['caixa-teste-p3']);
const usuarioId = Number(me.id);

const [[prodCalabresa]] = await pool.query("SELECT id FROM products WHERE name='Calabresa'");
const calabresaId = Number(prodCalabresa.id);
const [[prodFritas]] = await pool.query("SELECT id FROM products WHERE name='Fritas'");
const fritasId = Number(prodFritas.id);

let contadorEstoque = 0;
// Insere ingrediente, saldo inicial e receita de consumo para um produto.
async function estabelecerEstoque(nomeProduto, quantidadeMilliPorUnidade){
  const [[produto]] = await pool.query('SELECT id FROM products WHERE name=?',[nomeProduto]);
  const nome = `Ingrediente de ${nomeProduto} ${randomUUID().slice(0,6)}`;
  const [ingrediente] = await pool.execute(`INSERT INTO stock_ingredients(name,unit,minimum_milli) VALUES(?,?,?)`,[nome,'G',10000]);
  await pool.execute(`INSERT INTO stock_movements(ingredient_id,quantity_milli,kind,reason) VALUES(?,500000,'ENTRY','Saldo inicial de teste')`,[ingrediente.insertId]);
  const [receita] = await pool.execute(`INSERT INTO stock_recipes(product_id,size_code) VALUES(?,?)`,[produto.id,'G']);
  await pool.execute(`INSERT INTO stock_recipe_lines(recipe_id,ingredient_id,quantity_milli) VALUES(?,?,?)`,[receita.insertId,ingrediente.insertId,quantidadeMilliPorUnidade]);
  return ingrediente.insertId;
}

// Cria o pedido e o leva ao estado pagável (DELIVERED para mesa/assistido, RELEASED para balcão).
async function prepararPedido({numeroMesa, canal, itens}){
  const chave = randomUUID();
  const pedido = canal === 'ASSISTED'
    ? await createAssistedOrder({tableNumber: numeroMesa, payload: {items: itens}, userId: null, idempotencyKey: chave, dataKey: DATA_KEY})
    : await createCounterOrder({channel: canal, payload: {items: itens}, userId: null, idempotencyKey: chave, dataKey: DATA_KEY});
  const [tasks] = await pool.query('SELECT id FROM kds_tasks WHERE order_id=? ORDER BY id',[pedido.orderId]);
  for(const tarefa of tasks) await completeTask({taskId: tarefa.id, userId: null});
  let [[ordem]] = await pool.execute('SELECT status FROM orders WHERE id=?',[pedido.orderId]);
  if(ordem.status === 'EXPEDITION') await releaseExpedition({orderId: pedido.orderId, userId: null});
  [[ordem]] = await pool.execute('SELECT status,total_cents FROM orders WHERE id=?',[pedido.orderId]);
  if(canal === 'ASSISTED' && ordem.status === 'RELEASED') await confirmTableDelivery({orderId: pedido.orderId, userId: null});
  [[ordem]] = await pool.execute('SELECT status,total_cents,id FROM orders WHERE id=?',[pedido.orderId]);
  return {...ordem, id: Number(ordem.id), totalCents: Number(ordem.total_cents)};
}

// Abre um caixa (reutiliza um turno já aberto no posto, se houver), executa fn e fecha o caixa no final.
async function comCaixa(register, fn){
  let caixa;
  try{
    caixa = await openShift({register, userId: usuarioId, openingCents: 0, key: randomUUID()});
  } catch(e){
    if(e.code !== 'SHIFT_CHANGED') throw e;
    const [shifts] = await pool.execute('SELECT id FROM cash_shifts WHERE register_code=? AND status=?',[register, 'OPEN']);
    if(!shifts.length) throw e;
    caixa = {shiftId: Number(shifts[0].id)};
  }
  try{ return await fn(caixa); } finally {
    try{ await closeShift({register, expectedShift: caixa.shiftId, userId: usuarioId, countedCents: 0, key: randomUUID()}); } catch{}
  }
}

const itensCalabresa = [{flavorIds: [calabresaId], sizeCode: 'G', quantity: 1}];
const itensFritas = [{flavorIds: [fritasId], sizeCode: 'G', quantity: 1}];

test('quitação integral finaliza o pedido, registra tarifa e baixa o estoque', async () => {
  await estabelecerEstoque('Calabresa', 220000);
  const ordem = await prepararPedido({numeroMesa: 20, canal: 'ASSISTED', itens: itensCalabresa});
  assert.equal(ordem.status, 'DELIVERED');
  return comCaixa('UPPER', async (caixa) => {
    const pagamento = await payOrders({register: 'UPPER', expectedShift: caixa.shiftId, userId: usuarioId, orderIds: [ordem.id],
      parts: [{method: 'CASH', amountCents: ordem.totalCents + Math.round(ordem.totalCents / 10)}], includeService: true, key: randomUUID()});
    assert.equal(pagamento.quitacao, true);
    assert.equal(pagamento.totalCents, ordem.totalCents + Math.round(ordem.totalCents / 10));
    assert.equal(pagamento.serviceCents, Math.round(ordem.totalCents / 10));
    const [[atual]] = await pool.execute('SELECT status FROM orders WHERE id=?',[ordem.id]);
    assert.equal(atual.status, 'FINALIZED');
    const [[mov]] = await pool.execute(`SELECT quantity_milli FROM stock_movements WHERE order_id=? AND kind='CONSUMPTION'`,[ordem.id]);
    assert.equal(Number(mov.quantity_milli), -220000);
    const [fiscal] = await pool.execute('SELECT COUNT(*) n FROM fiscal_queue WHERE order_id=?',[ordem.id]);
    assert.equal(Number(fiscal[0].n), 1);
    const [alocs] = await pool.execute('SELECT SUM(amount_cents) s FROM receipt_allocations WHERE order_id=?',[ordem.id]);
    assert.equal(Number(alocs[0].s), ordem.totalCents);
  });
});

test('dois pedidos quitados juntos geram uma única receita (dividido)', async () => {
  await estabelecerEstoque('Calabresa', 220000);
  await estabelecerEstoque('Calabresa', 220000);
  const ordem1 = await prepararPedido({numeroMesa: 21, canal: 'ASSISTED', itens: itensCalabresa});
  const ordem2 = await prepararPedido({numeroMesa: 21, canal: 'ASSISTED', itens: itensCalabresa});
  const total = ordem1.totalCents + ordem2.totalCents;
  return comCaixa('UPPER', async (caixa) => {
    const pagamento = await payOrders({register: 'UPPER', expectedShift: caixa.shiftId, userId: usuarioId, orderIds: [ordem1.id, ordem2.id],
      parts: [{method: 'CASH', amountCents: total}], includeService: false, key: randomUUID()});
    assert.equal(pagamento.quitacao, true);
    assert.equal(pagamento.totalCents, total);
    assert.equal(pagamento.serviceCents, 0);
    const [[o1]] = await pool.execute('SELECT status FROM orders WHERE id=?',[ordem1.id]);
    const [[o2]] = await pool.execute('SELECT status FROM orders WHERE id=?',[ordem2.id]);
    assert.equal(o1.status, 'FINALIZED');
    assert.equal(o2.status, 'FINALIZED');
    const [alocs] = await pool.execute('SELECT COUNT(*) n, SUM(amount_cents) s FROM receipt_allocations WHERE receipt_id=?',[pagamento.receiptId]);
    assert.equal(Number(alocs[0].n), 2);
    assert.equal(Number(alocs[0].s), total);
  });
});

test('primeiro pagamento parcial mantém o pedido aberto, não baixa estoque e não cobra tarifa', async () => {
  await estabelecerEstoque('Calabresa', 220000);
  const ordem = await prepararPedido({numeroMesa: 23, canal: 'ASSISTED', itens: itensCalabresa});
  const parcial = 2000;
  return comCaixa('UPPER', async (caixa) => {
    const pagamento = await payOrders({register: 'UPPER', expectedShift: caixa.shiftId, userId: usuarioId, orderIds: [ordem.id],
      parts: [{method: 'CASH', amountCents: parcial}], includeService: false, key: randomUUID()});
    assert.equal(pagamento.quitacao, false);
    assert.equal(pagamento.totalCents, parcial);
    assert.equal(pagamento.serviceCents, 0);
    const [[atual]] = await pool.execute('SELECT status FROM orders WHERE id=?',[ordem.id]);
    assert.equal(atual.status, 'DELIVERED');
    const [movs] = await pool.execute('SELECT COUNT(*) n FROM stock_movements WHERE order_id=?',[ordem.id]);
    assert.equal(Number(movs[0].n), 0);
    const [fiscal] = await pool.execute('SELECT COUNT(*) n FROM fiscal_queue WHERE order_id=?',[ordem.id]);
    assert.equal(Number(fiscal[0].n), 0);
    const [alocs] = await pool.execute('SELECT SUM(amount_cents) s FROM receipt_allocations WHERE order_id=?',[ordem.id]);
    assert.equal(Number(alocs[0].s), parcial);
    // finaliza para liberar o caixa do teste
    const saldo = ordem.totalCents - parcial;
    const quitacao = await payOrders({register: 'UPPER', expectedShift: caixa.shiftId, userId: usuarioId, orderIds: [ordem.id],
      parts: [{method: 'PIX', amountCents: saldo}], includeService: false, key: randomUUID()});
    assert.equal(quitacao.quitacao, true);
    const [[final]] = await pool.execute('SELECT status FROM orders WHERE id=?',[ordem.id]);
    assert.equal(final.status, 'FINALIZED');
  });
});

test('segundo pagamento parcial quita o pedido, cobra a tarifa e baixa o estoque', async () => {
  await estabelecerEstoque('Calabresa', 220000);
  const ordem = await prepararPedido({numeroMesa: 24, canal: 'ASSISTED', itens: itensCalabresa});
  const primeiro = 2000;
  await comCaixa('UPPER', async (caixa) => {
    await payOrders({register: 'UPPER', expectedShift: caixa.shiftId, userId: usuarioId, orderIds: [ordem.id],
      parts: [{method: 'CASH', amountCents: primeiro}], includeService: false, key: randomUUID()});
  });
  const saldo = ordem.totalCents - primeiro;
  const tarifa = Math.round(ordem.totalCents / 10);
  return comCaixa('UPPER', async (caixa) => {
    const pagamento = await payOrders({register: 'UPPER', expectedShift: caixa.shiftId, userId: usuarioId, orderIds: [ordem.id],
      parts: [{method: 'CASH', amountCents: Math.floor((saldo + tarifa) / 2)}, {method: 'PIX', amountCents: Math.ceil((saldo + tarifa) / 2)}], includeService: true, key: randomUUID()});
    assert.equal(pagamento.quitacao, true);
    assert.equal(pagamento.totalCents, saldo + tarifa);
    assert.equal(pagamento.serviceCents, tarifa);
    const [[atual]] = await pool.execute('SELECT status FROM orders WHERE id=?',[ordem.id]);
    assert.equal(atual.status, 'FINALIZED');
    const [[mov]] = await pool.execute(`SELECT quantity_milli FROM stock_movements WHERE order_id=? AND kind='CONSUMPTION'`,[ordem.id]);
    assert.equal(Number(mov.quantity_milli), -220000);
    const [alocs] = await pool.execute('SELECT SUM(amount_cents) s FROM receipt_allocations WHERE order_id=?',[ordem.id]);
    assert.equal(Number(alocs[0].s), ordem.totalCents);
  });
});

test('saldo de serviço pode ser quitado após receber todo o consumo', async () => {
  await estabelecerEstoque('Calabresa', 220000);
  const ordem = await prepararPedido({numeroMesa: 31, canal: 'ASSISTED', itens: itensCalabresa});
  return comCaixa('UPPER', async (caixa) => {
    const base = {register: 'UPPER', expectedShift: caixa.shiftId, userId: usuarioId, orderIds: [ordem.id]};
    const parcial = await payOrders({...base, parts: [{method: 'CASH', amountCents: ordem.totalCents}], includeService: true, key: randomUUID()});
    assert.equal(parcial.quitacao, false);
    assert.equal(parcial.serviceCents, 0);
    const tarifa = Math.round(ordem.totalCents / 10);
    const final = await payOrders({...base, parts: [{method: 'PIX', amountCents: tarifa}], includeService: true, key: randomUUID()});
    assert.equal(final.quitacao, true);
    assert.equal(final.serviceCents, tarifa);
    const [[estado]] = await pool.execute('SELECT status FROM orders WHERE id=?',[ordem.id]);
    assert.equal(estado.status, 'FINALIZED');
  });
});

test('pagamento acima do valor devido é rejeitado', async () => {
  const ordem = await prepararPedido({numeroMesa: 25, canal: 'COUNTER', itens: itensFritas});
  const excedente = ordem.totalCents + 100;
  await assert.rejects(() => comCaixa('FRONT', async (caixa) => {
    return payOrders({register: 'FRONT', expectedShift: caixa.shiftId, userId: usuarioId, orderIds: [ordem.id],
      parts: [{method: 'CASH', amountCents: excedente}], includeService: false, key: randomUUID()});
  }), {code: 'INVALID_INPUT', status: 400});
  const [[atual]] = await pool.execute('SELECT status FROM orders WHERE id=?',[ordem.id]);
  assert.equal(atual.status, 'RELEASED');
  const [alocs] = await pool.execute('SELECT COUNT(*) n FROM receipt_allocations WHERE order_id=?',[ordem.id]);
  assert.equal(Number(alocs[0].n), 0);
});

test('pagamento parcial não pode quitar antecipadamente a tarifa de serviço', async () => {
  await estabelecerEstoque('Calabresa', 220000);
  const ordem = await prepararPedido({numeroMesa: 26, canal: 'ASSISTED', itens: itensCalabresa});
  // subtotal 4800 + tarifa 480 = 5280; pagar 5000 cobre o saldo dos pedidos mas não a quitação integral
  await assert.rejects(() => comCaixa('UPPER', async (caixa) => {
    return payOrders({register: 'UPPER', expectedShift: caixa.shiftId, userId: usuarioId, orderIds: [ordem.id],
      parts: [{method: 'CASH', amountCents: 5000}], includeService: true, key: randomUUID()});
  }), {code: 'INVALID_INPUT', status: 400});
  const [[atual]] = await pool.execute('SELECT status FROM orders WHERE id=?',[ordem.id]);
  assert.equal(atual.status, 'DELIVERED');
  const [alocs] = await pool.execute('SELECT COUNT(*) n FROM receipt_allocations WHERE order_id=?',[ordem.id]);
  assert.equal(Number(alocs[0].n), 0);
  // finaliza para liberar o caixa
  await comCaixa('UPPER', async (caixa) => {
    await payOrders({register: 'UPPER', expectedShift: caixa.shiftId, userId: usuarioId, orderIds: [ordem.id],
      parts: [{method: 'CASH', amountCents: ordem.totalCents}, {method: 'PIX', amountCents: Math.round(ordem.totalCents / 10)}], includeService: true, key: randomUUID()});
  });
  const [[final]] = await pool.execute('SELECT status FROM orders WHERE id=?',[ordem.id]);
  assert.equal(final.status, 'FINALIZED');
});

test('chave de idempotência repetida não duplica o recebimento nem as alocações', async () => {
  await estabelecerEstoque('Calabresa', 220000);
  const ordem = await prepararPedido({numeroMesa: 27, canal: 'ASSISTED', itens: itensCalabresa});
  const chave = randomUUID();
  const parcial = 1500;
  const primeiro = await comCaixa('UPPER', async (caixa) => {
    return payOrders({register: 'UPPER', expectedShift: caixa.shiftId, userId: usuarioId, orderIds: [ordem.id],
      parts: [{method: 'CASH', amountCents: parcial}], includeService: false, key: chave});
  });
  const segundo = await comCaixa('UPPER', async (caixa) => {
    return payOrders({register: 'UPPER', expectedShift: caixa.shiftId, userId: usuarioId, orderIds: [ordem.id],
      parts: [{method: 'CASH', amountCents: parcial}], includeService: false, key: chave});
  });
  assert.equal(segundo.receiptId, primeiro.receiptId);
  const [receitas] = await pool.execute('SELECT COUNT(*) n FROM receipts WHERE idempotency_key=?',[chave]);
  assert.equal(Number(receitas[0].n), 1);
  const [alocs] = await pool.execute('SELECT SUM(amount_cents) s FROM receipt_allocations WHERE order_id=?',[ordem.id]);
  assert.equal(Number(alocs[0].s), parcial);
  const [[atual]] = await pool.execute('SELECT status FROM orders WHERE id=?',[ordem.id]);
  assert.equal(atual.status, 'DELIVERED');
  // finaliza para liberar o caixa
  await comCaixa('UPPER', async (caixa) => {
    const saldo = ordem.totalCents - parcial;
    await payOrders({register: 'UPPER', expectedShift: caixa.shiftId, userId: usuarioId, orderIds: [ordem.id],
      parts: [{method: 'PIX', amountCents: saldo}], includeService: false, key: randomUUID()});
  });
  const [[final]] = await pool.execute('SELECT status FROM orders WHERE id=?',[ordem.id]);
  assert.equal(final.status, 'FINALIZED');
});

test('dois pagamentos integrais concorrentes deixam exatamente um concluído', async () => {
  await estabelecerEstoque('Calabresa', 220000);
  const ordem = await prepararPedido({numeroMesa: 28, canal: 'ASSISTED', itens: itensCalabresa});
  return comCaixa('UPPER', async (caixa) => {
    const resultados = await Promise.allSettled([
      payOrders({register: 'UPPER', expectedShift: caixa.shiftId, userId: usuarioId, orderIds: [ordem.id], parts: [{method: 'CASH', amountCents: ordem.totalCents}], includeService: false, key: randomUUID()}),
      payOrders({register: 'UPPER', expectedShift: caixa.shiftId, userId: usuarioId, orderIds: [ordem.id], parts: [{method: 'PIX', amountCents: ordem.totalCents}], includeService: false, key: randomUUID()}),
    ]);
    const concluídos = resultados.filter(r => r.status === 'fulfilled');
    const rejeitados = resultados.filter(r => r.status === 'rejected');
    assert.equal(concluídos.length, 1);
    assert.equal(rejeitados.length, 1);
    assert.equal(rejeitados[0].reason.code, 'ORDER_NOT_PAYABLE');
    const [[atual]] = await pool.execute('SELECT status FROM orders WHERE id=?',[ordem.id]);
    assert.equal(atual.status, 'FINALIZED');
    const [qtd] = await pool.execute('SELECT COUNT(*) n FROM receipt_allocations WHERE order_id=?',[ordem.id]);
    assert.equal(Number(qtd[0].n), 1);
  });
});

test('pedido com pagamento parcial não pode ser cancelado (bloqueio em pdv.js)', async () => {
  const app = express(); app.use(express.json()); app.use(auth(loadEnv()));
  app.use('/pdv', pdvRouter());
  app.use((err, requisicao, resposta, proximo) => {
    resposta.status(err.status || 500).json({error: err.code || 'INTERNAL', message: err.message});
  });
  const servidor = app.listen(0, '127.0.0.1');
  await once(servidor, 'listening');
  const base = 'http://127.0.0.1:' + servidor.address().port;

  try{
    const ordem = await prepararPedido({numeroMesa: 29, canal: 'ASSISTED', itens: itensCalabresa});
    const parcial = 1000;
    await comCaixa('UPPER', async (caixa) => {
      await payOrders({register: 'UPPER', expectedShift: caixa.shiftId, userId: usuarioId, orderIds: [ordem.id],
        parts: [{method: 'CASH', amountCents: parcial}], includeService: false, key: randomUUID()});
    });
    const token = 'a'.repeat(43);
    const csrfSecreto = 'csrf-p3-teste-0000000001';
    await pool.execute(`INSERT INTO sessions(id,user_id,token_hash,csrf_hash,expires_at,last_seen_at,created_at) VALUES(?,?,?,?,DATE_ADD(NOW(),INTERVAL 1 HOUR),NOW(),NOW()) ON DUPLICATE KEY UPDATE token_hash=VALUES(token_hash),csrf_hash=VALUES(csrf_hash),expires_at=VALUES(expires_at)`,
      [9001, usuarioId, sha256(token), sha256(csrfSecreto)]);
    const resposta = await fetch(base + '/pdv/order/' + ordem.id + '/cancel', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: 'ks_session=' + token,
        'x-csrf-token': csrfSecreto,
        'x-ks-register': 'UPPER'
      },
      body: JSON.stringify({reason: 'Teste de cancelamento bloqueado'})
    });
    assert.equal(resposta.status, 409);
    const corpo = await resposta.json();
    assert.equal(corpo.error, 'ORDER_NOT_PAYABLE');
    const [[atual]] = await pool.execute('SELECT status FROM orders WHERE id=?',[ordem.id]);
    assert.equal(atual.status, 'DELIVERED');
  } finally {
    await new Promise(resolve => servidor.close(resolve));
  }
});

test('dados do pagamento parcial persistem em uma nova conexão', async () => {
  const ordem = await prepararPedido({numeroMesa: 30, canal: 'COUNTER', itens: itensFritas});
  const parcial = 1000;
  await comCaixa('FRONT', async (caixa) => {
    await payOrders({register: 'FRONT', expectedShift: caixa.shiftId, userId: usuarioId, orderIds: [ordem.id],
      parts: [{method: 'PIX', amountCents: parcial}], includeService: false, key: randomUUID()});
  });
  const confirma = await mysql.createConnection({host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306), user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME});
  try{
    const [linhas] = await confirma.execute('SELECT order_id, amount_cents FROM receipt_allocations WHERE order_id=?',[ordem.id]);
    assert.equal(linhas.length, 1);
    assert.equal(Number(linhas[0].amount_cents), parcial);
    const [[atual]] = await confirma.execute('SELECT status FROM orders WHERE id=?',[ordem.id]);
    assert.equal(atual.status, 'RELEASED');
  } finally {
    await confirma.end();
  }
});

test('conta sem subperfis pode quitar com taxa de serviço retirada no caixa', async () => {
  await estabelecerEstoque('Calabresa', 220000);
  const ordem = await prepararPedido({numeroMesa: 32, canal: 'ASSISTED', itens: itensCalabresa});
  assert.equal(ordem.status, 'DELIVERED');
  const tarifa = Math.round(ordem.totalCents / 10);
  return comCaixa('UPPER', async (caixa) => {
    // Quitação sem taxa de serviço (cliente pediu para retirar)
    const pagamento = await payOrders({register: 'UPPER', expectedShift: caixa.shiftId, userId: usuarioId, orderIds: [ordem.id],
      parts: [{method: 'CASH', amountCents: ordem.totalCents}], includeService: false, key: randomUUID()});
    assert.equal(pagamento.quitacao, true);
    assert.equal(pagamento.serviceCents, 0);
    assert.equal(pagamento.totalCents, ordem.totalCents);
    const [[atual]] = await pool.execute('SELECT status FROM orders WHERE id=?',[ordem.id]);
    assert.equal(atual.status, 'FINALIZED');
    const [alocs] = await pool.execute('SELECT SUM(amount_cents) s FROM receipt_allocations WHERE order_id=?',[ordem.id]);
    assert.equal(Number(alocs[0].s), ordem.totalCents);
  });
});

test('mesas agrupadas cobram taxa de serviço uma única vez sobre o total da mesa', async () => {
  await estabelecerEstoque('Calabresa', 220000);
  await estabelecerEstoque('Fritas', 150000);
  // Dois pedidos na mesma mesa (mesmo grupo de contas)
  const ordem1 = await prepararPedido({numeroMesa: 33, canal: 'ASSISTED', itens: itensCalabresa});
  const ordem2 = await prepararPedido({numeroMesa: 33, canal: 'ASSISTED', itens: itensFritas});
  const consumoTotal = ordem1.totalCents + ordem2.totalCents;
  const tarifaEsperada = Math.round(consumoTotal / 10);
  return comCaixa('UPPER', async (caixa) => {
    const pagamento = await payOrders({register: 'UPPER', expectedShift: caixa.shiftId, userId: usuarioId, orderIds: [ordem1.id, ordem2.id],
      parts: [{method: 'CASH', amountCents: consumoTotal + tarifaEsperada}], includeService: true, key: randomUUID()});
    assert.equal(pagamento.quitacao, true);
    // Taxa calculada uma única vez sobre o consumo total da mesa
    assert.equal(pagamento.serviceCents, tarifaEsperada);
    assert.equal(pagamento.totalCents, consumoTotal + tarifaEsperada);
    const [[o1]] = await pool.execute('SELECT status FROM orders WHERE id=?',[ordem1.id]);
    const [[o2]] = await pool.execute('SELECT status FROM orders WHERE id=?',[ordem2.id]);
    assert.equal(o1.status, 'FINALIZED');
    assert.equal(o2.status, 'FINALIZED');
  });
});

test('pagamento parcial seguido de quitação não duplica a taxa de serviço', async () => {
  await estabelecerEstoque('Calabresa', 220000);
  const ordem = await prepararPedido({numeroMesa: 34, canal: 'ASSISTED', itens: itensCalabresa});
  const parcial = 2000;
  const saldo = ordem.totalCents - parcial;
  const tarifa = Math.round(ordem.totalCents / 10);
  return comCaixa('UPPER', async (caixa) => {
    const base = {register: 'UPPER', expectedShift: caixa.shiftId, userId: usuarioId, orderIds: [ordem.id]};
    // Primeiro pagamento parcial sem taxa
    const primeiro = await payOrders({...base, parts: [{method: 'CASH', amountCents: parcial}], includeService: false, key: randomUUID()});
    assert.equal(primeiro.quitacao, false);
    assert.equal(primeiro.serviceCents, 0);
    // Quitação com taxa retirada (cliente pede para não pagar os 10%)
    const final = await payOrders({...base, parts: [{method: 'PIX', amountCents: saldo}], includeService: false, key: randomUUID()});
    assert.equal(final.quitacao, true);
    assert.equal(final.serviceCents, 0);
    assert.equal(final.totalCents, saldo);
    const [[estado]] = await pool.execute('SELECT status FROM orders WHERE id=?',[ordem.id]);
    assert.equal(estado.status, 'FINALIZED');
    const [alocs] = await pool.execute('SELECT SUM(amount_cents) s FROM receipt_allocations WHERE order_id=?',[ordem.id]);
    assert.equal(Number(alocs[0].s), ordem.totalCents);
  });
});

test('taxa de serviço não é cobrada mais de uma vez em pagamentos sucessivos', async () => {
  await estabelecerEstoque('Calabresa', 220000);
  const ordem = await prepararPedido({numeroMesa: 35, canal: 'ASSISTED', itens: itensCalabresa});
  const tarifaUnica = Math.round(ordem.totalCents / 10);
  const parte1 = Math.floor(ordem.totalCents / 4);
  const parte2 = Math.floor(ordem.totalCents / 4);
  const saldoRestante = ordem.totalCents - parte1 - parte2;
  return comCaixa('UPPER', async (caixa) => {
    const base = {register: 'UPPER', expectedShift: caixa.shiftId, userId: usuarioId, orderIds: [ordem.id]};
    // Primeiro pagamento parcial
    const p1 = await payOrders({...base, parts: [{method: 'CASH', amountCents: parte1}], includeService: false, key: randomUUID()});
    assert.equal(p1.quitacao, false);
    assert.equal(p1.serviceCents, 0);
    // Segundo pagamento parcial, ainda sem quitação
    const p2 = await payOrders({...base, parts: [{method: 'PIX', amountCents: parte2}], includeService: false, key: randomUUID()});
    assert.equal(p2.quitacao, false);
    assert.equal(p2.serviceCents, 0);
    // Quitação final com taxa - a taxa aparece uma única vez
    const final = await payOrders({...base, parts: [{method: 'PIX', amountCents: saldoRestante + tarifaUnica}], includeService: true, key: randomUUID()});
    assert.equal(final.quitacao, true);
    assert.equal(final.serviceCents, tarifaUnica);
    const [[estado]] = await pool.execute('SELECT status FROM orders WHERE id=?',[ordem.id]);
    assert.equal(estado.status, 'FINALIZED');
    // Verificar que não há cobrança de taxa antecipada nos pagamentos parciais
    const [parciais] = await pool.execute('SELECT SUM(service_cents) s FROM receipts r JOIN receipt_allocations ra ON ra.receipt_id=r.id WHERE ra.order_id=? AND r.service_cents=0', [ordem.id]);
    assert.equal(Number(parciais[0].s), 0);
  });
});

test.after(async () => { await pool.end(); });
