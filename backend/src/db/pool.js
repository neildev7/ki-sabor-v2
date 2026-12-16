import mysql from 'mysql2/promise';
import { loadEnv } from '../config/env.js';
const env=loadEnv();
export const pool=mysql.createPool({host:env.db.host,port:env.db.port,user:env.db.user,password:env.db.password,database:env.db.database,waitForConnections:true,connectionLimit:20,queueLimit:100,enableKeepAlive:true,timezone:'Z',decimalNumbers:true});
export async function tx(fn,{retries=3}={}){
  let last;
  for(let attempt=0;attempt<retries;attempt++){
    const c=await pool.getConnection();
    try{await c.beginTransaction();const out=await fn(c);await c.commit();return out;}catch(err){last=err;try{await c.rollback();}catch{};if(!['ER_LOCK_DEADLOCK','ER_LOCK_WAIT_TIMEOUT'].includes(err?.code)||attempt===retries-1)throw err;}finally{c.release();}
  }
  throw last;
}
