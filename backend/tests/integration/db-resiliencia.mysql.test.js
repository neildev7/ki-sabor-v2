import test from 'node:test';
import assert from 'node:assert/strict';
import mysql from 'mysql2/promise';
import { pool, tx as transacao, healthcheck } from '../../src/db/pool.js';

// Run explicitely against a freshly prepared, isolated test database.
if(process.env.DB_HOST!=='127.0.0.1'||!/^ki_sabor_test_[a-z0-9_]+$/.test(process.env.DB_NAME||'')){
  throw Error('Informe o banco MySQL isolado de teste.');
}

const CHAVE_A = 'p4-resiliencia-a';
const CHAVE_B = 'p4-resiliencia-b';

async function limparLinhas(){
  await pool.execute(`DELETE FROM settings WHERE setting_key IN (?,?)`,[CHAVE_A,CHAVE_B]);
}
await limparLinhas();

test('healthcheck do banco responde ok com latência no pool da aplicação', async () => {
  const resultado = await healthcheck();
  assert.equal(resultado.ok, true);
  assert.ok(Number.isInteger(resultado.latencyMs) && resultado.latencyMs >= 0);
});

test('pool falha rápido em host inalcançável em vez de travar indefinidamente', async () => {
  const morto = mysql.createPool({
    host: '10.255.255.1', port: 3306, user: 'root', password: '',
    database: process.env.DB_NAME, connectTimeout: 600,
  });
  let falhou = false;
  let conectou = false;
  try{
    await morto.getConnection();
    conectou = true;
  }catch(falha){
    falhou = true;
    assert.ok(['ECONNREFUSED','ETIMEDOUT','ENETUNREACH','EHOSTUNREACH'].includes(falha.code), falha.code);
  }finally{
    await morto.end();
  }
  assert.equal(conectou, false);
  assert.equal(falhou, true);
});

test('transacao repete deadlock real entre transacoes concorrentes e ambas concluem', async () => {
  await pool.execute(`INSERT INTO settings(setting_key,value_json) VALUES(?,?), (?,?) ON DUPLICATE KEY UPDATE value_json=VALUES(value_json)`,
    [CHAVE_A,'1',CHAVE_B,'1']);
  const inicio = Date.now();
  const resultados = await Promise.allSettled([
    transacao(async c => {
      await c.execute('UPDATE settings SET value_json=? WHERE setting_key=?', ['2', CHAVE_A]);
      await new Promise(resolve => setTimeout(resolve, 80));
      await c.execute('UPDATE settings SET value_json=? WHERE setting_key=?', ['2', CHAVE_B]);
    }),
    transacao(async c => {
      await c.execute('UPDATE settings SET value_json=? WHERE setting_key=?', ['2', CHAVE_B]);
      await new Promise(resolve => setTimeout(resolve, 80));
      await c.execute('UPDATE settings SET value_json=? WHERE setting_key=?', ['2', CHAVE_A]);
    }),
  ]);
  const duracao = Date.now() - inicio;
  const concluidas = resultados.filter(r => r.status === 'fulfilled').length;
  const rejeitadas = resultados.filter(r => r.status === 'rejected').length;
  assert.equal(concluidas, 2, `esperavam-se 2 concluidas (duracao=${duracao}ms)`);
  assert.equal(rejeitadas, 0);
  const [[a]] = await pool.execute('SELECT value_json FROM settings WHERE setting_key=?', [CHAVE_A]);
  const [[b]] = await pool.execute('SELECT value_json FROM settings WHERE setting_key=?', [CHAVE_B]);
  assert.equal(a.value_json, 2);
  assert.equal(b.value_json, 2);
});

test('transacao repete automaticamente quando a conexao cai durante a transacao', async () => {
  await pool.execute(`INSERT INTO settings(setting_key,value_json) VALUES(?, '5') ON DUPLICATE KEY UPDATE value_json=VALUES(value_json)`, [CHAVE_A]);
  const c1 = await pool.getConnection();
  await c1.beginTransaction();
  const [[me]] = await c1.query('SELECT CONNECTION_ID() AS id');
  await c1.execute('UPDATE settings SET value_json=? WHERE setting_key=?', ['6', CHAVE_A]);
  const c2 = await pool.getConnection();
  await c2.execute(`KILL CONNECTION ${Number(me.id)}`);
  // O kill é processado de forma assíncrona pelo servidor: repete o comando na conexao
  // morta até que a perda de conexao surfice (com limite de espera).
  let erroDaConexaoMorta = null;
  for(let i = 0; i < 40 && !erroDaConexaoMorta; i += 1){
    try{ await c1.execute('SELECT 1'); }catch(falha){ erroDaConexaoMorta = falha; }
    if(!erroDaConexaoMorta) await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(erroDaConexaoMorta, 'a conexao morta deveria falhar no próximo comando');
  const codigoOuMensagem = String(erroDaConexaoMorta?.code||erroDaConexaoMorta.message);
  assert.ok(/PROTOCOL_CONNECTION_LOST|ECONNRESET|EPIPE|ECONNREFUSED|closed state/i.test(codigoOuMensagem), codigoOuMensagem);

  const saida = await transacao(async c => {
    await c.execute('UPDATE settings SET value_json=? WHERE setting_key=?', ['7', CHAVE_A]);
    await c.execute('SELECT 1');
    return 'feito';
  }, {retries: 4});
  assert.equal(saida, 'feito');
  const [[atual]] = await pool.execute('SELECT value_json FROM settings WHERE setting_key=?', [CHAVE_A]);
  assert.equal(atual.value_json, 7);

  try{ await c1.rollback(); await c1.release(); }catch{}
  try{ await c2.release(); }catch{}
});

test('transacao repete o numero configurado de vezes antes de lancar o ultimo erro', async () => {
  let tentativas = 0;
  const saida = await transacao(async c => {
    tentativas += 1;
    if(tentativas === 1){
      const erro = new Error('deadlock simulado');
      erro.code = 'ER_LOCK_DEADLOCK';
      throw erro;
    }
    await c.execute('UPDATE settings SET value_json=? WHERE setting_key=?', ['8', CHAVE_A]);
    return tentativas;
  });
  assert.equal(saida, 2);
  assert.equal(tentativas, 2);
});

test('transacao esgota tentativas com host inalcançavel e lança o ultimo erro sem travar', async () => {
  const morto = mysql.createPool({
    host: '10.255.255.1', port: 3306, user: 'root', password: '',
    database: process.env.DB_NAME, connectTimeout: 400,
  });
  let erro;
  try{
    await transacao(async c => 'nunca', {retries: 2, pool: morto});
  }catch(falha){ erro = falha; }finally{
    await morto.end();
  }
  assert.ok(erro, 'esperava-se erro depois de esgotar as tentativas');
});

test.after(async () => {
  await limparLinhas();
  await pool.end();
});
