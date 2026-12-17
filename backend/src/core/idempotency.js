import { sha256 } from './security.js';
import { fail as falhar } from './errors.js';
import { parseDbJson as interpretarJsonDoBanco } from './dbJson.js';

async function comIdempotencia(
  conn,
  {scope: escopo,key: chave,payload: dadosPedido,userId: usuarioId=null,storeResponse=(valor)=>valor,restoreResponse=(valor)=>valor},
  effect
) {
  if(!chave || String(chave).length<16 || String(chave).length>200) falhar('INVALID_INPUT',400);
  const requestHash=sha256(JSON.stringify(dadosPedido??null));
  try {
    await conn.execute(`INSERT INTO idempotency_keys(scope, idem_key, user_id, request_hash, state, expires_at) VALUES (?,?,?,?, 'PENDING', DATE_ADD(NOW(), INTERVAL 24 HOUR))`,[escopo,chave,usuarioId,requestHash]);
  } catch (falha) {
    if(falha?.code!=='ER_DUP_ENTRY') throw falha;
    const [[linha]]=await conn.execute(`SELECT user_id,request_hash,state,response_json FROM idempotency_keys WHERE scope=? AND idem_key=? FOR UPDATE`,[escopo,chave]);
    if(!linha) throw falha;
    const storedUser=linha.user_id==null?null:Number(linha.user_id),currentUser=usuarioId==null?null:Number(usuarioId);if(storedUser!==currentUser)falhar('IDEMPOTENCY_CONFLICT',409);
    if(linha.request_hash!==requestHash) falhar('IDEMPOTENCY_CONFLICT',409);
    if(linha.state==='DONE') return await restoreResponse(interpretarJsonDoBanco(linha.response_json),conn);
    falhar('IDEMPOTENCY_CONFLICT',409);
  }
  const resposta=await effect();
  const stored=await storeResponse(resposta,conn);
  await conn.execute(`UPDATE idempotency_keys SET state='DONE', response_json=? WHERE scope=? AND idem_key=?`,[JSON.stringify(stored),escopo,chave]);
  return resposta;
}

export { comIdempotencia as withIdempotency };
