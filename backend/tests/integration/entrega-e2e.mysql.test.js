// Teste de ponta a ponta (dados simulados) do fluxo de entrega:
//
//   cotação via POST /delivery/quote (modo demonstração) → pedido via
//   POST /orders/delivery com o token da cotação → rastreio via POST /track.
//
// Também cobre o fluxo de retirada (Pendência 2): POST /orders/pickup → /track.
//
// Executa SOMENTE contra um banco MySQL isolado de teste, com credenciais do
// backend/.env (arquivo secreto, versionado fora do repo). Não altera o banco
// real da pizzaria.
//
// Execução (a partir de backend/):
//   DEMO_OPERATION_READY=1 node --env-file=.env node --test tests/integration/entrega-e2e.mysql.test.js
//
// DEMO_OPERATION_READY=1 é obrigatório: ativa a cotação em modo demonstração
// (sem ViaCEP/Google Routes) nas rotas públicas. Sem ele, os testes de
// entrega falham propositalmente com mensagem clara.
// As credenciais do banco não estão disponíveis neste ambiente de revisão,
// portanto a suíte não pôde ser executada aqui — segue o mesmo guarda de
// isolamento das demais suítes *.mysql.test.js.

import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {configureSyntheticStock} from './stock-fixture.js';
import {pool} from '../../src/db/pool.js';
import {loadEnv} from '../../src/config/env.js';
import { roteadorPublico as publicRouter } from '../../src/routes/public.js';
import express from 'express';
import {sha256} from '../../src/core/security.js';

if(process.env.DB_HOST!=='127.0.0.1'||!/^ki_sabor_test_[a-z0-9_]+$/.test(process.env.DB_NAME||'')){
  throw Error('Informe o banco MySQL isolado de teste.');
}
if(process.env.DEMO_OPERATION_READY!=='1'){
  throw Error('Execute com DEMO_OPERATION_READY=1 (cotação de entrega em modo demonstração).');
}

const DATA_KEY=process.env.DATA_ENCRYPTION_KEY;
assert.ok(DATA_KEY,'DATA_ENCRYPTION_KEY obrigatório');

const ambiente=loadEnv();
const app=express();
app.use(express.json());
app.use('/', publicRouter(ambiente));
app.use((err, requisicao, resposta, proximo)=>{
  resposta.status(err.status||500).json({error:err.code||'INTERNAL', message:err.message});
});
const servidor=app.listen(0,'127.0.0.1');
await once(servidor,'listening');
const base='http://127.0.0.1:'+servidor.address().port;

async function json(caminho, corpo, headers={}){
  const resposta=await fetch(base+caminho,{
    method:'POST',headers:{'Content-Type':'application/json',...headers},body:corpo?JSON.stringify(corpo):undefined});
  return {status:resposta.status, corpo: await resposta.json()};
}

const hoje = new Date();
const diaSemana = String(hoje.toLocaleString('en-US',{timeZone:'America/Sao_Paulo',weekday:'short'}));
const diaMap={Sun:0,Mon:1,Tue:2,Wed:3,Thu:4,Fri:5,Sat:6};
const dia = diaMap[diaSemana];

// Horário de funcionamento aberto todos os dias para PICKUP e DELIVERY (mesma
// política do seed em modo demonstração: 00:00-23:59 mais 23:59-00:01).
async function abrirCanais(){
  for(const canal of ['PICKUP','DELIVERY']){
    await pool.execute('DELETE FROM operation_schedule WHERE channel=?',[canal]);
    for(let d=0;d<7;d++){
      await pool.execute("INSERT INTO operation_schedule(channel,day_of_week,open_time,close_time,active) VALUES(?,?,'00:00','23:59',1),(?,?,'23:59','00:01',1)",[canal,d,canal,d]);
    }
  }
}

// Garante produto e tamanho usados pelos pedidos (sem dependir do seed ter rodado).
async function garantirCatalogo(){
  await configureSyntheticStock(pool);
  const [[produto]]=await pool.query("SELECT id,price_cents FROM products WHERE name='Calabresa'");
  let calabresaId;
  if(produto){
    calabresaId=Number(produto.id);
  }else{
    const [r]=await pool.execute(
      `INSERT INTO products(name,category,description,price_cents,kind,half_half_enabled,station,requires_prep,available,featured,ingredients,allergens,food_info_reviewed)
       VALUES(?,?,?,?,?,1,'PIZZAIOLO',0,1,0,?,NULL,0)`,
      ['Calabresa','Pizzas salgadas','Mussarela, calabresa e cebola',4800,'SAVORY','Mussarela, calabresa e cebola']);
    calabresaId=Number(r.insertId);
  }
  await pool.execute(
    `INSERT INTO global_sizes(code,name,extra_cents,discount_cents,slices_count,sort_order,active)
     VALUES('G','Grande',0,0,8,2,1) ON DUPLICATE KEY UPDATE active=1`);
  return {calabresaId, precoCalabresa: produto ? Number(produto.price_cents) : 4800};
}

const cliente={
  customerName:'Cliente Teste Entrega',
  customerPhone:'(12) 98877-6655',
};

const itensPizza=({calabresaId})=>[{flavorIds:[calabresaId],sizeCode:'G',quantity:1}];

// --- Retirada (Pendência 2) ---

test('retirada cria pedido rastreável com canal PICKUP e total sem taxa de entrega', async () => {
  await abrirCanais();
  await pool.execute(`INSERT INTO settings(setting_key,value_json) VALUES('operation',?)
    ON DUPLICATE KEY UPDATE value_json=VALUES(value_json)`,
    [JSON.stringify({pauseQr:true,pausePickup:false,pauseDelivery:true,tableOrderEnabled:false,notice:'',deliveryRadiusKm:8,deliveryBaseCents:500,deliveryPerKmCents:150,quoteMinutes:15,retentionDays:90})]);
  const {calabresaId,precoCalabresa} = await garantirCatalogo();
  const chave=randomUUID();
  const resposta = await json('/orders/pickup',{
    ...cliente,
    items:itensPizza({calabresaId}),
    expectedTotalCents: precoCalabresa,
  },{'idempotency-key':chave});
  assert.equal(resposta.status, 201);
  assert.ok(Number.isInteger(resposta.corpo.orderId)&&resposta.corpo.orderId>0);
  assert.equal(typeof resposta.corpo.trackingToken,'string');
  assert.ok(resposta.corpo.trackingToken.length>=20);
  assert.equal(resposta.corpo.totalCents, precoCalabresa);

  const [[ordem]] = await pool.execute('SELECT channel,total_cents,tracking_hash FROM orders WHERE id=?',[resposta.corpo.orderId]);
  assert.equal(ordem.channel,'PICKUP');
  assert.equal(Number(ordem.total_cents), precoCalabresa);

  const rastreio = await json('/track',{trackingToken:resposta.corpo.trackingToken});
  assert.equal(rastreio.status, 200);
  assert.equal(rastreio.corpo.status,'CONFIRMED');
  assert.equal(rastreio.corpo.channel,'PICKUP');
  assert.equal(rastreio.corpo.deliveryStatus, null);

  // Idempotência: mesma chave não duplica o pedido.
  const repetida = await json('/orders/pickup',{
    ...cliente,items:itensPizza({calabresaId}),expectedTotalCents: precoCalabresa,
  },{'idempotency-key':chave});
  assert.equal(repetida.status, 201);
  assert.equal(repetida.corpo.orderId, resposta.corpo.orderId);
  const [contagem] = await pool.execute('SELECT COUNT(*) n FROM orders WHERE tracking_hash=?',[sha256(resposta.corpo.trackingToken)]);
  assert.equal(Number(contagem[0].n), 1);
});

// --- Entrega (Pendência 1) ---

test('cotação em modo demonstração retorna token válido, tarifa e distância', async () => {
  await abrirCanais();
  await pool.execute(`INSERT INTO settings(setting_key,value_json) VALUES('operation',?)
    ON DUPLICATE KEY UPDATE value_json=VALUES(value_json)`,
    [JSON.stringify({pauseQr:true,pausePickup:false,pauseDelivery:false,tableOrderEnabled:false,notice:'Demonstração de teste.',deliveryRadiusKm:8,deliveryBaseCents:500,deliveryPerKmCents:150,quoteMinutes:15,retentionDays:90})]);
  await garantirCatalogo();

  const resposta = await json('/delivery/quote',{demoPoint:'MATRIZ'});
  assert.equal(resposta.status, 200);
  const {quoteToken, feeCents, distanceMeters, durationSeconds, expiresInSeconds, address} = resposta.corpo;
  assert.equal(typeof quoteToken,'string');
  assert.ok(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.[A-Za-z0-9_-]{16,64}\.[0-9a-f]{64}$/.test(quoteToken),
    'formato do token da cotação inválido');
  assert.ok(Number.isInteger(feeCents)&&feeCents>0);
  assert.ok(Number.isInteger(distanceMeters)&&distanceMeters>0);
  assert.ok(Number.isInteger(durationSeconds)&&durationSeconds>0);
  assert.ok(Number.isInteger(expiresInSeconds)&&expiresInSeconds>0);
  assert.equal(address.demo, true);
  // Sem ponto de demonstração informado: rejeitado.
  const invalida = await json('/delivery/quote',{});
  assert.equal(invalida.status, 400);
  return {quoteToken, feeCents};
});

test('pedido de entrega é criado com o token da cotação, total com taxa e rastreio', async () => {
  await abrirCanais();
  await pool.execute(`INSERT INTO settings(setting_key,value_json) VALUES('operation',?)
    ON DUPLICATE KEY UPDATE value_json=VALUES(value_json)`,
    [JSON.stringify({pauseQr:true,pausePickup:false,pauseDelivery:false,tableOrderEnabled:false,notice:'Demonstração de teste.',deliveryRadiusKm:8,deliveryBaseCents:500,deliveryPerKmCents:150,quoteMinutes:15,retentionDays:90})]);
  const {calabresaId,precoCalabresa} = await garantirCatalogo();
  const {quoteToken, feeCents} = await (async()=>{
    const r = await json('/delivery/quote',{demoPoint:'MATRIZ'});
    assert.equal(r.status, 200);
    return r.corpo;
  })();

  const chave=randomUUID();
  const resposta = await json('/orders/delivery',{
    ...cliente,
    items:itensPizza({calabresaId}),
    expectedTotalCents: precoCalabresa+feeCents,
  },{'idempotency-key':chave,'x-delivery-quote':quoteToken});
  assert.equal(resposta.status, 201);
  assert.ok(Number.isInteger(resposta.corpo.orderId)&&resposta.corpo.orderId>0);
  assert.equal(typeof resposta.corpo.trackingToken,'string');
  assert.equal(resposta.corpo.totalCents, precoCalabresa+feeCents);

  const [[ordem]] = await pool.execute('SELECT channel,total_cents,tracking_hash,address_cipher IS NOT NULL AS endereco_cifrado FROM orders WHERE id=?',[resposta.corpo.orderId]);
  assert.equal(ordem.channel,'DELIVERY');
  assert.equal(Number(ordem.total_cents), precoCalabresa+feeCents);
  assert.equal(ordem.endereco_cifrado, 1);

  const rastreio = await json('/track',{trackingToken:resposta.corpo.trackingToken});
  assert.equal(rastreio.status, 200);
  assert.equal(rastreio.corpo.status,'CONFIRMED');
  assert.equal(rastreio.corpo.channel,'DELIVERY');
  assert.equal(rastreio.corpo.deliveryStatus, null);

  // Cotação usada: não pode criar outro pedido.
  const usada = await json('/orders/delivery',{
    ...cliente,items:itensPizza({calabresaId}),expectedTotalCents: precoCalabresa+feeCents,
  },{'idempotency-key':randomUUID(),'x-delivery-quote':quoteToken});
  assert.equal(usada.status, 409);
  assert.equal(usada.corpo.error, 'QUOTE_USED');

  // Token inválido: rejeitado.
  const invalida = await json('/orders/delivery',{
    ...cliente,items:itensPizza({calabresaId}),expectedTotalCents: precoCalabresa+feeCents,
  },{'idempotency-key':randomUUID(),'x-delivery-quote':'nao-e-um-token-valido'});
  assert.equal(invalida.status, 409);
  assert.equal(invalida.corpo.error, 'INVALID_QUOTE');

  // Idempotência: mesma chave devolve o mesmo pedido sem duplicar.
  const repetida = await json('/orders/delivery',{
    ...cliente,items:itensPizza({calabresaId}),expectedTotalCents: precoCalabresa+feeCents,
  },{'idempotency-key':chave,'x-delivery-quote':quoteToken});
  assert.equal(repetida.status, 201);
  assert.equal(repetida.corpo.orderId, resposta.corpo.orderId);
  const [contagem] = await pool.execute('SELECT COUNT(*) n FROM orders WHERE tracking_hash=?',[sha256(resposta.corpo.trackingToken)]);
  assert.equal(Number(contagem[0].n), 1);
});

test('token de rastreio desconhecido retorna 404', async () => {
  const resposta = await json('/track',{trackingToken:'x'.repeat(32)});
  assert.equal(resposta.status, 404);
  assert.equal(resposta.corpo.error, 'NOT_FOUND');
});

test.after(async () => {
  await new Promise(resolve => servidor.close(resolve));
  await pool.end();
});
