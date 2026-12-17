import { Router } from 'express';
import { pool as conexoes, tx as transacao } from '../db/pool.js';
import { roles as papeis } from '../middleware/auth.js';
import { encryptJson as cifrarJson, decryptJson as decifrarJson } from '../core/security.js';
import { customerInput as dadosDoCliente } from '../core/customerInput.js';
import { fail as falhar } from '../core/errors.js';
import { numericParams as parametrosNumericos } from '../middleware/http.js';

function reveal(linha, ambiente) {
  let profile={notes:'',address:{}};
  if (linha.profile_cipher) profile=decifrarJson(linha.profile_cipher,ambiente.dataKey,ambiente.previousDataKey);
  return {id:linha.id,name:linha.name,phone:linha.phone,createdAt:linha.created_at,...profile};
}
async function registrarAuditoria(c,usuarioId,acao,id){
  await c.execute(`INSERT INTO audit_log(user_id,action,entity_type,entity_id,data_json,created_at) VALUES(?,?, 'CUSTOMER',?,NULL,NOW())`,[usuarioId,acao,String(id)]);
}

function roteadorDeClientes(ambiente) {
  const r=Router();parametrosNumericos(r);r.use(papeis('MANAGER'));
  r.get('/',async(requisicao,resposta,proximo)=>{try{
    const consulta=String(requisicao.query.search||'').trim().slice(0,120);
    const digits=consulta.replace(/\D/g,'');
    const [linhas]=await conexoes.execute(`SELECT c.id,c.name,c.phone,c.created_at,
       (SELECT COUNT(*) FROM orders o WHERE o.customer_phone=c.phone AND o.status='FINALIZED') paid_orders,
       (SELECT COALESCE(SUM(o.total_cents),0) FROM orders o WHERE o.customer_phone=c.phone AND o.status='FINALIZED') total_paid_cents
       FROM customers c WHERE c.name LIKE ? OR (?<>'' AND c.phone LIKE ?) ORDER BY c.name LIMIT 100`,[`%${consulta.replace(/[\\%_]/g,'\\$&')}%`,digits,`%${digits}%`]);
    resposta.json({customers:linhas.map(x=>({id:x.id,name:x.name,phone:x.phone,createdAt:x.created_at,paidOrders:Number(x.paid_orders),totalPaidCents:Number(x.total_paid_cents)}))});
  }catch(e){proximo(e)}});
  r.get('/:id',async(requisicao,resposta,proximo)=>{try{
    const [[linha]]=await conexoes.execute(`SELECT * FROM customers WHERE id=?`,[Number(requisicao.params.id)]);
    if(!linha) falhar('INVALID_INPUT',404);
    const [pedidos]=await conexoes.execute(`SELECT id,channel,status,total_cents,created_at FROM orders WHERE customer_phone=? ORDER BY created_at DESC LIMIT 100`,[linha.phone]);
    resposta.json({customer:reveal(linha,ambiente),orders:pedidos.map(x=>({...x,total_cents:Number(x.total_cents)}))});
  }catch(e){proximo(e)}});
  r.post('/',async(requisicao,resposta,proximo)=>{try{
    const dados=dadosDoCliente(requisicao.body),cipher=cifrarJson(dados.profile,ambiente.dataKey);
    const id=await transacao(async c=>{const [resultado]=await c.execute(`INSERT INTO customers(name,phone,profile_cipher) VALUES(?,?,?)`,[dados.name,dados.phone,cipher]);await registrarAuditoria(c,requisicao.user.id,'CUSTOMER_CREATED',resultado.insertId);return resultado.insertId;});
    resposta.status(201).json({id});
  }catch(e){proximo(e)}});
  r.put('/:id',async(requisicao,resposta,proximo)=>{try{
    const id=Number(requisicao.params.id),dados=dadosDoCliente(requisicao.body),cipher=cifrarJson(dados.profile,ambiente.dataKey);
    await transacao(async c=>{const [resultado]=await c.execute(`UPDATE customers SET name=?,phone=?,profile_cipher=? WHERE id=?`,[dados.name,dados.phone,cipher,id]);if(!resultado.affectedRows)falhar('INVALID_INPUT',404);await registrarAuditoria(c,requisicao.user.id,'CUSTOMER_UPDATED',id);});
    resposta.json({ok:true});
  }catch(e){proximo(e)}});
  r.delete('/:id',async(requisicao,resposta,proximo)=>{try{
    const id=Number(requisicao.params.id);
    await transacao(async c=>{const [resultado]=await c.execute(`DELETE FROM customers WHERE id=?`,[id]);if(!resultado.affectedRows)falhar('INVALID_INPUT',404);await registrarAuditoria(c,requisicao.user.id,'CUSTOMER_DELETED',id);});
    resposta.json({ok:true});
  }catch(e){proximo(e)}});
  return r;
}

export { roteadorDeClientes as customersRouter };
