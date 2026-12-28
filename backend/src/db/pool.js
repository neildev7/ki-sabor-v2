import mysql from 'mysql2/promise';
import { loadEnv as carregarAmbiente } from '../config/env.js';
const ambiente=carregarAmbiente();
const conexoes=mysql.createPool({host:ambiente.db.host,port:ambiente.db.port,user:ambiente.db.user,password:ambiente.db.password,database:ambiente.db.database,waitForConnections:true,connectionLimit:20,queueLimit:100,enableKeepAlive:true,timezone:'Z',decimalNumbers:true,allowPublicKeyRetrieval:ambiente.nodeEnv!=='production'});
export { conexoes as pool };

async function transacao(fn, {retries=3}={}) {
  let ultimo;
  for(let attempt=0;attempt<retries;attempt++){
    const c=await conexoes.getConnection();
    try{await c.beginTransaction();const saida=await fn(c);await c.commit();return saida;}catch(falha){ultimo=falha;try{await c.rollback();}catch{};if(!['ER_LOCK_DEADLOCK','ER_LOCK_WAIT_TIMEOUT'].includes(falha?.code)||attempt===retries-1)throw falha;}finally{c.release();}
  }
  throw ultimo;
}

export { transacao as tx };
