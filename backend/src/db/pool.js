import mysql from 'mysql2/promise';
import { loadEnv as carregarAmbiente } from '../config/env.js';
const ambiente=carregarAmbiente();

// Erros transitórios de conexão/concorrência: a operação pode ser repetida com segurança numa
// nova conexão. O MySQL desfaz toda transação aberta quando a conexão cai, e as chaves de
// idempotência (comIdempotencia) protegem escritas duplicadas de uma nova tentativa.
const ERROS_TRANSITORIOS = new Set([
  'ER_LOCK_DEADLOCK','ER_LOCK_WAIT_TIMEOUT',
  'PROTOCOL_CONNECTION_LOST','ECONNRESET','EPIPE','ECONNREFUSED','ETIMEDOUT','EHOSTUNREACH','ENETUNREACH'
]);

const conexoes=mysql.createPool({host:ambiente.db.host,port:ambiente.db.port,user:ambiente.db.user,password:ambiente.db.password,database:ambiente.db.database,waitForConnections:true,connectionLimit:20,queueLimit:100,enableKeepAlive:true,timezone:'Z',decimalNumbers:true,connectTimeout:5000,allowPublicKeyRetrieval:ambiente.nodeEnv!=='production',ssl:ambiente.nodeEnv==='production'?{rejectUnauthorized:false}:undefined});
export { conexoes as pool };

// Repete a transação automaticamente em erros transitórios. `pool` permite injetar um pool
// diferente (ex.: host inalcançável) nos testes de resiliência.
async function transacao(fn, {retries=3, pool: poolDoBanco=conexoes}={}) {
  let ultimo;
  for(let attempt=0;attempt<retries;attempt++){
    const c=await poolDoBanco.getConnection();
    try{await c.beginTransaction();const saida=await fn(c);await c.commit();return saida;}catch(falha){ultimo=falha;try{await c.rollback();}catch{};if(!ERROS_TRANSITORIOS.has(falha?.code)||attempt===retries-1)throw falha;}finally{c.release();}
  }
  throw ultimo;
}

// Healthcheck real do banco: abre uma conexão do pool e faz ping, com prazo. Retorna um
// resultado em vez de lançar, para que um endpoint de prontidão possa reportar sem derrubar a API.
async function healthcheck({timeoutMs=5000}={}) {
  let c;
  const inicio=Date.now();
  try{
    c=await conexoes.getConnection();
    await Promise.race([c.ping(), new Promise((_,rejeitar)=>setTimeout(()=>rejeitar(new Error('CHECK_TIMEOUT')),timeoutMs))]);
    return {ok:true,latencyMs:Date.now()-inicio};
  }catch(falha){
    return {ok:false,latencyMs:Date.now()-inicio,error:String(falha?.code||falha.message)};
  }finally{
    if(c){try{await c.release();}catch{}}
  }
}

export { transacao as tx, healthcheck };
