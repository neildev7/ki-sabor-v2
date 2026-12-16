import { Router } from 'express';
import { pool, tx } from '../db/pool.js';
import { roles } from '../middleware/auth.js';
import { encryptJson, decryptJson } from '../core/security.js';
import { customerInput } from '../core/customerInput.js';
import { fail } from '../core/errors.js';
import { numericParams } from '../middleware/http.js';

function reveal(row, env) {
  let profile={notes:'',address:{}};
  if (row.profile_cipher) profile=decryptJson(row.profile_cipher,env.dataKey,env.previousDataKey);
  return {id:row.id,name:row.name,phone:row.phone,createdAt:row.created_at,...profile};
}
async function audit(c,userId,action,id){
  await c.execute(`INSERT INTO audit_log(user_id,action,entity_type,entity_id,data_json,created_at) VALUES(?,?, 'CUSTOMER',?,NULL,NOW())`,[userId,action,String(id)]);
}
export function customersRouter(env){
  const r=Router();numericParams(r);r.use(roles('MANAGER'));
  r.get('/',async(req,res,next)=>{try{
    const query=String(req.query.search||'').trim().slice(0,120);
    // Search is parameterized and limited; no wildcard input is executed as SQL.
    const [rows]=await pool.execute(`SELECT c.id,c.name,c.phone,c.created_at,
       (SELECT COUNT(*) FROM orders o WHERE o.customer_phone=c.phone AND o.status='FINALIZED') paid_orders,
       (SELECT COALESCE(SUM(o.total_cents),0) FROM orders o WHERE o.customer_phone=c.phone AND o.status='FINALIZED') total_paid_cents
       FROM customers c WHERE c.name LIKE ? OR c.phone LIKE ? ORDER BY c.name LIMIT 100`,[`%${query.replace(/[\\%_]/g,'\\$&')}%`,`%${query.replace(/\D/g,'')}%`]);
    res.json({customers:rows.map(x=>({id:x.id,name:x.name,phone:x.phone,createdAt:x.created_at,paidOrders:Number(x.paid_orders),totalPaidCents:Number(x.total_paid_cents)}))});
  }catch(e){next(e)}});
  r.get('/:id',async(req,res,next)=>{try{
    const [[row]]=await pool.execute(`SELECT * FROM customers WHERE id=?`,[Number(req.params.id)]);
    if(!row) fail('INVALID_INPUT',404);
    const [orders]=await pool.execute(`SELECT id,channel,status,total_cents,created_at FROM orders WHERE customer_phone=? ORDER BY created_at DESC LIMIT 100`,[row.phone]);
    res.json({customer:reveal(row,env),orders:orders.map(x=>({...x,total_cents:Number(x.total_cents)}))});
  }catch(e){next(e)}});
  r.post('/',async(req,res,next)=>{try{
    const data=customerInput(req.body),cipher=encryptJson(data.profile,env.dataKey);
    const id=await tx(async c=>{const [result]=await c.execute(`INSERT INTO customers(name,phone,profile_cipher) VALUES(?,?,?)`,[data.name,data.phone,cipher]);await audit(c,req.user.id,'CUSTOMER_CREATED',result.insertId);return result.insertId;});
    res.status(201).json({id});
  }catch(e){next(e)}});
  r.put('/:id',async(req,res,next)=>{try{
    const id=Number(req.params.id),data=customerInput(req.body),cipher=encryptJson(data.profile,env.dataKey);
    await tx(async c=>{const [result]=await c.execute(`UPDATE customers SET name=?,phone=?,profile_cipher=? WHERE id=?`,[data.name,data.phone,cipher,id]);if(!result.affectedRows)fail('INVALID_INPUT',404);await audit(c,req.user.id,'CUSTOMER_UPDATED',id);});
    res.json({ok:true});
  }catch(e){next(e)}});
  r.delete('/:id',async(req,res,next)=>{try{
    const id=Number(req.params.id);
    await tx(async c=>{const [result]=await c.execute(`DELETE FROM customers WHERE id=?`,[id]);if(!result.affectedRows)fail('INVALID_INPUT',404);await audit(c,req.user.id,'CUSTOMER_DELETED',id);});
    res.json({ok:true});
  }catch(e){next(e)}});
  return r;
}
