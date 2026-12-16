import { sha256 } from './security.js';
import { fail } from './errors.js';
import { parseDbJson } from './dbJson.js';
export async function withIdempotency(conn,{scope,key,payload,userId=null,storeResponse=(value)=>value,restoreResponse=(value)=>value},effect){
  if(!key || String(key).length<16 || String(key).length>200) fail('INVALID_INPUT',400);
  const requestHash=sha256(JSON.stringify(payload??null));
  try {
    await conn.execute(`INSERT INTO idempotency_keys(scope, idem_key, user_id, request_hash, state, expires_at) VALUES (?,?,?,?, 'PENDING', DATE_ADD(NOW(), INTERVAL 24 HOUR))`,[scope,key,userId,requestHash]);
  } catch (err) {
    if(err?.code!=='ER_DUP_ENTRY') throw err;
    const [[row]]=await conn.execute(`SELECT user_id,request_hash,state,response_json FROM idempotency_keys WHERE scope=? AND idem_key=? FOR UPDATE`,[scope,key]);
    if(!row) throw err;
    const storedUser=row.user_id==null?null:Number(row.user_id),currentUser=userId==null?null:Number(userId);if(storedUser!==currentUser)fail('IDEMPOTENCY_CONFLICT',409);
    if(row.request_hash!==requestHash) fail('IDEMPOTENCY_CONFLICT',409);
    if(row.state==='DONE') return await restoreResponse(parseDbJson(row.response_json),conn);
    fail('IDEMPOTENCY_CONFLICT',409);
  }
  const response=await effect();
  const stored=await storeResponse(response,conn);
  await conn.execute(`UPDATE idempotency_keys SET state='DONE', response_json=? WHERE scope=? AND idem_key=?`,[JSON.stringify(stored),scope,key]);
  return response;
}
