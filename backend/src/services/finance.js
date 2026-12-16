import {recordSale} from './receiptDocuments.js';
import {serviceCents,endVisitIfSettled} from './tableService.js';
import {checkShift,assertOrderDesk} from '../core/register.js';
import { tx } from '../db/pool.js';
import { fail } from '../core/errors.js';
import { assertCents } from '../core/money.js';
import { withIdempotency } from '../core/idempotency.js';

export async function openShift({register,expectedShift,userId,openingCents,key}){
  try{return await tx(async c=>withIdempotency(c,{scope:'CASH_OPEN',key,payload:{register,openingCents},userId},async()=>{
    const [[open]]=await c.execute(`SELECT id FROM cash_shifts WHERE register_code=? AND status='OPEN' FOR UPDATE`,[register]);
    if(open) fail('SHIFT_CHANGED',409);
    const [r]=await c.execute(`INSERT INTO cash_shifts(register_code,opened_by,status,opening_cents,opened_at) VALUES(?,?,'OPEN',?,NOW())`,[register,userId,assertCents(openingCents)]);
    await audit(c,userId,'CASH_OPENED','CASH_SHIFT',r.insertId,{register,openingCents});
    return {shiftId:r.insertId};
  }));}catch(e){if(e?.code==='ER_DUP_ENTRY')fail('INVALID_INPUT',409);throw e;}
}

export async function payOrders({register,expectedShift,userId,orderIds,parts,key,includeService}){
  return tx(async c=>withIdempotency(c,{scope:'PAYMENT',key,payload:{register,orderIds,parts,includeService},userId},async()=>{
    const [[shift]]=await c.execute(`SELECT id FROM cash_shifts WHERE register_code=? AND status='OPEN' FOR UPDATE`,[register]);
    checkShift(shift,expectedShift);
    if(!Array.isArray(orderIds)||!orderIds.length||orderIds.length>50) fail('INVALID_INPUT',400);
    const ids=[...new Set(orderIds.map(Number))];if(ids.length!==orderIds.length||ids.some(id=>!Number.isInteger(id)||id<=0))fail('INVALID_INPUT',400);
    const [orders]=await c.query(`SELECT o.id,o.status,o.total_cents,o.table_id,o.channel,t.floor,t.group_id,o.service_declined FROM orders o LEFT JOIN tables t ON t.id=o.table_id WHERE o.id IN (${ids.map(()=>'?').join(',')}) ORDER BY o.id FOR UPDATE`,ids);
    if(orders.length!==ids.length||orders.some(o=>{if(['TABLE','ASSISTED'].includes(o.channel))return o.status!=='DELIVERED';if(['COUNTER','PHONE','PICKUP'].includes(o.channel))return o.status!=='RELEASED';return true;})) fail('ORDER_NOT_PAYABLE',409);
    assertOrderDesk(orders,register);
    await assertSingleAccount(c,orders);
    const [alloc]=await c.query(`SELECT order_id,amount_cents FROM receipt_allocations WHERE order_id IN (${ids.map(()=>'?').join(',')}) ORDER BY order_id,receipt_id FOR UPDATE`,ids);
    const paid=new Map();for(const x of alloc)paid.set(Number(x.order_id),(paid.get(Number(x.order_id))||0)+Number(x.amount_cents));
    const subtotal=orders.reduce((s,o)=>s+Number(o.total_cents)-(paid.get(Number(o.id))||0),0);
    if(includeService!==undefined&&typeof includeService!=='boolean')fail('INVALID_INPUT',400);
    if(includeService){
      if(orders.some(o=>!o.table_id||!['TABLE','ASSISTED'].includes(o.channel)))fail('INVALID_INPUT',400);
      const [refused]=await c.execute(`SELECT o.id FROM orders o JOIN tables t ON t.id=o.table_id
        WHERE (t.id=? OR t.group_id=?) AND o.status NOT IN('CANCELLED','FINALIZED')
        AND o.service_declined=1 LIMIT 1 FOR UPDATE`,[orders[0].table_id,orders[0].group_id]);
      if(refused.length)fail('ACCOUNT_CHANGED',409);
    }
    const fee=includeService?serviceCents(subtotal):0;
    const due=subtotal+fee;
    if(due<=0) fail('ORDER_NOT_PAYABLE',409);
    if(!Array.isArray(parts)||parts.length<1||parts.length>4)fail('INVALID_INPUT',400);if(parts.some(p=>!p||typeof p.method!=='string'||!Number.isSafeInteger(p.amountCents)))fail('INVALID_INPUT',400);const normalized=parts.map(p=>({method:String(p.method),amountCents:assertCents(Number(p.amountCents),1)}));
    if(normalized.reduce((s,p)=>s+p.amountCents,0)!==due) fail('INVALID_INPUT',400);
    if(normalized.some(p=>!['CASH','PIX','CARD','OTHER'].includes(p.method))||new Set(normalized.map(p=>p.method)).size!==normalized.length) fail('INVALID_INPUT',400);
    const [rr]=await c.execute(`INSERT INTO receipts(cash_shift_id,source,total_cents,service_cents,idempotency_key,created_at) VALUES(?,'COUNTER',?,?,?,NOW())`,[shift.id,due,fee,key]);
    for(const p of normalized) await c.execute(`INSERT INTO receipt_parts(receipt_id,method,amount_cents) VALUES(?,?,?)`,[rr.insertId,p.method,p.amountCents]);
    for(const o of orders){
      const remaining=Number(o.total_cents)-(paid.get(Number(o.id))||0);
      await c.execute(`INSERT INTO receipt_allocations(receipt_id,order_id,amount_cents) VALUES(?,?,?)`,[rr.insertId,o.id,remaining]);
      await c.execute(`INSERT INTO fiscal_queue(order_id,status,created_at) VALUES(?,'PENDING',NOW()) ON DUPLICATE KEY UPDATE order_id=order_id`,[o.id]);
      if(['COUNTER','PHONE','PICKUP'].includes(o.channel))await c.execute(`UPDATE orders SET status='FINALIZED',delivered_at=COALESCE(delivered_at,NOW()),finalized_at=NOW() WHERE id=?`,[o.id]);else await c.execute(`UPDATE orders SET status='FINALIZED',finalized_at=NOW() WHERE id=?`,[o.id]);
    }
    await endVisitIfSettled(c,orders[0].table_id);
    await recordSale(c,rr.insertId);
    await audit(c,userId,'PAYMENT_RECORDED','RECEIPT',rr.insertId,{register,orderIds:ids,subtotalCents:subtotal,serviceCents:fee,totalCents:due,parts:normalized});
    return {receiptId:rr.insertId,subtotalCents:subtotal,serviceCents:fee,totalCents:due};
  }));
}

export async function addCashMovement({register,expectedShift,userId,type,amountCents,reason,key}){
  return tx(async c=>withIdempotency(c,{scope:`CASH_${type}`,key,payload:{register,type,amountCents,reason},userId},async()=>{
    if(!['SUPPLY','WITHDRAWAL'].includes(type)) fail('INVALID_INPUT',400);
    const amount=assertCents(Number(amountCents),1),why=String(reason||'').trim().slice(0,200);
    if(why.length<3) fail('INVALID_INPUT',400);
    const [[shift]]=await c.execute(`SELECT id FROM cash_shifts WHERE register_code=? AND status='OPEN' FOR UPDATE`,[register]);checkShift(shift,expectedShift);
    const [r]=await c.execute(`INSERT INTO cash_movements(cash_shift_id,type,amount_cents,reason,created_by,created_at) VALUES(?,?,?,?,?,NOW())`,[shift.id,type,amount,why,userId]);
    await audit(c,userId,`CASH_${type}`,'CASH_MOVEMENT',r.insertId,{register,amountCents:amount,reason:why});
    return {movementId:r.insertId};
  }));
}

export async function closeShift({register,expectedShift,userId,countedCents,key}){
  return tx(async c=>withIdempotency(c,{scope:'CASH_CLOSE',key,payload:{register,countedCents},userId},async()=>{
    const counted=assertCents(Number(countedCents));
    const [[shift]]=await c.execute(`SELECT * FROM cash_shifts WHERE register_code=? AND status='OPEN' FOR UPDATE`,[register]);checkShift(shift,expectedShift);
    const [active]=await c.execute(`SELECT o.id FROM orders o LEFT JOIN tables t ON t.id=o.table_id
      WHERE o.status IN('CONFIRMED','PRODUCTION','EXPEDITION','RELEASED','DELIVERED')
        AND COALESCE(t.floor,'FRONT')=? ORDER BY o.id FOR UPDATE`,[register]);
    const [settle]=register==='FRONT'?await c.execute(`SELECT id FROM deliveries WHERE status='SETTLEMENT_PENDING' ORDER BY id FOR UPDATE`):[[]];
    if(active.length||settle.length) fail('CASH_SHIFT_BLOCKED',409,{activeOrders:active.length,pendingSettlements:settle.length});
    const summary=await calculateSummary(c,shift);
    const difference=counted-summary.expectedCents;
    await c.execute(`UPDATE cash_shifts SET status='CLOSED',closed_at=NOW(),counted_cents=?,expected_cents=?,difference_cents=? WHERE id=?`,[counted,summary.expectedCents,difference,shift.id]);
    await audit(c,userId,'CASH_CLOSED','CASH_SHIFT',shift.id,{register,countedCents:counted,expectedCents:summary.expectedCents,differenceCents:difference});
    return {shiftId:shift.id,countedCents:counted,expectedCents:summary.expectedCents,differenceCents:difference,fiscalPending:summary.fiscalPending};
  }));
}

export async function shiftSummary(register){
  return tx(async c=>{
    const [[s]]=await c.execute(`SELECT * FROM cash_shifts WHERE register_code=? AND status='OPEN' LIMIT 1`,[register]);
    if(!s) return {open:false};
    return {open:true,shift:s,...await calculateSummary(c,s)};
  });
}

export async function shiftHistory(register){
  return tx(async c=>{const [rows]=await c.query(`SELECT cs.*,u.name opened_by_name FROM cash_shifts cs LEFT JOIN users u ON u.id=cs.opened_by WHERE cs.register_code=? ORDER BY cs.opened_at DESC,cs.id DESC LIMIT 20`,[register]);const [legacy]=await c.query("SELECT cs.*,u.name opened_by_name FROM cash_shifts cs LEFT JOIN users u ON u.id=cs.opened_by WHERE cs.register_code='LEGACY' ORDER BY cs.opened_at DESC,cs.id DESC LIMIT 20");return{shifts:rows,legacy};});
}

async function assertSingleAccount(c,orders){
  const tableOrders=orders.filter(o=>o.table_id!=null),counter=orders.filter(o=>o.table_id==null);
  if(tableOrders.length&&counter.length) fail('INVALID_INPUT',409);
  if(counter.length>1) fail('INVALID_INPUT',409);
  const ids=[...new Set(tableOrders.map(o=>Number(o.table_id)))];
  if(ids.length<=1)return;
  const [tables]=await c.query(`SELECT id,group_id FROM tables WHERE id IN (${ids.map(()=>'?').join(',')}) ORDER BY id FOR UPDATE`,ids);
  const groups=new Set(tables.map(t=>t.group_id).filter(Boolean));
  if(tables.length!==ids.length||groups.size!==1||tables.some(t=>!t.group_id)) fail('INVALID_INPUT',409);
}

async function calculateSummary(c,s){
  const [[sales]]=await c.execute(`SELECT
    COALESCE(SUM(CASE WHEN rp.method='CASH' AND rec.source='COUNTER' THEN rp.amount_cents ELSE 0 END),0) cash_sales,
    COALESCE(SUM(CASE WHEN rp.method='PIX' THEN rp.amount_cents ELSE 0 END),0) pix_sales,
    COALESCE(SUM(CASE WHEN rp.method='CARD' THEN rp.amount_cents ELSE 0 END),0) card_sales,
    COALESCE(SUM(CASE WHEN rp.method='OTHER' THEN rp.amount_cents ELSE 0 END),0) other_sales
    FROM receipts rec JOIN receipt_parts rp ON rp.receipt_id=rec.id WHERE rec.cash_shift_id=?`,[s.id]);
  const [[movements]]=await c.execute(`SELECT COALESCE(SUM(CASE WHEN type IN('SUPPLY','COURIER_CASH') THEN amount_cents WHEN type='WITHDRAWAL' THEN -amount_cents ELSE 0 END),0) net FROM cash_movements WHERE cash_shift_id=?`,[s.id]);
  const [recent]=await c.execute(`SELECT type,amount_cents,reason,created_at FROM cash_movements WHERE cash_shift_id=? ORDER BY created_at DESC LIMIT 30`,[s.id]);
  const [[fiscal]]=await c.execute(`SELECT COUNT(DISTINCT fq.order_id) n FROM fiscal_queue fq JOIN receipt_allocations ra ON ra.order_id=fq.order_id JOIN receipts r ON r.id=ra.receipt_id WHERE r.cash_shift_id=? AND fq.status IN('PENDING','REJECTED')`,[s.id]);
  const [[service]]=await c.execute('SELECT COALESCE(SUM(service_cents),0) total FROM receipts WHERE cash_shift_id=?',[s.id]);
  return {sales,serviceCents:Number(service.total),expectedCents:Number(s.opening_cents)+Number(sales.cash_sales)+Number(movements.net),movements:recent,fiscalPending:Number(fiscal.n)};
}
async function audit(c,userId,action,entityType,entityId,data){await c.execute(`INSERT INTO audit_log(user_id,action,entity_type,entity_id,data_json,created_at) VALUES(?,?,?,?,?,NOW())`,[userId,action,entityType,String(entityId),JSON.stringify(data)]);}
