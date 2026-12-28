import {recordOrderEarning} from './loyalty.js';
import {consumeOrderStock} from './ingredientStock.js';
import {recordSale as registrarVenda} from './receiptDocuments.js';
import {checkShift as conferirTurno} from '../core/register.js';
import { tx as transacao } from '../db/pool.js';import { withIdempotency as comIdempotencia } from '../core/idempotency.js';import { fail as falhar } from '../core/errors.js';

async function acertarEntrega({deliveryId,userId: usuarioId,key: chave,expectedShift: turnoEsperado}) {return transacao(async c=>comIdempotencia(c,{scope:'COURIER_SETTLEMENT',key: chave,payload:{deliveryId},userId: usuarioId},async()=>{
 const [[turno]]=await c.execute(`SELECT id FROM cash_shifts WHERE status='OPEN' AND register_code='FRONT' FOR UPDATE`);conferirTurno(turno,turnoEsperado);
 const [[d]]=await c.execute(`SELECT d.*,o.total_cents FROM deliveries d JOIN orders o ON o.id=d.order_id WHERE d.id=? FOR UPDATE`,[deliveryId]);if(!d||d.status!=='SETTLEMENT_PENDING')falhar('INVALID_INPUT',409);if(!d.received_method||!Number.isInteger(Number(d.received_cents))||Number(d.received_cents)!==Number(d.total_cents))falhar('INVALID_INPUT',409);
 const idem=`courier:${d.id}:${chave}`;const [r]=await c.execute(`INSERT INTO receipts(cash_shift_id,source,total_cents,idempotency_key,created_at) VALUES(?,'COURIER',?,?,NOW())`,[turno.id,d.received_cents,idem]);await c.execute(`INSERT INTO receipt_parts(receipt_id,method,amount_cents) VALUES(?,?,?)`,[r.insertId,d.received_method,d.received_cents]);await c.execute(`INSERT INTO receipt_allocations(receipt_id,order_id,amount_cents) VALUES(?,?,?)`,[r.insertId,d.order_id,d.received_cents]);
 if(d.received_method==='CASH')await c.execute(`INSERT INTO cash_movements(cash_shift_id,type,amount_cents,reason,created_by,created_at) VALUES(?,'COURIER_CASH',?,'Acerto de motoboy',?,NOW())`,[turno.id,d.received_cents,usuarioId]);
 await c.execute(`INSERT INTO fiscal_queue(order_id,status,created_at) VALUES(?,'PENDING',NOW()) ON DUPLICATE KEY UPDATE order_id=order_id`,[d.order_id]);await c.execute(`UPDATE deliveries SET status='SETTLED',settled_at=NOW() WHERE id=?`,[deliveryId]);await c.execute(`UPDATE orders SET status='FINALIZED',finalized_at=NOW() WHERE id=?`,[d.order_id]);await c.execute(`INSERT INTO audit_log(user_id,action,entity_type,entity_id,data_json,created_at) VALUES(?,?,?,?,?,NOW())`,[usuarioId,'DELIVERY_SETTLED','DELIVERY',String(d.id),JSON.stringify({orderId:d.order_id,receiptId:r.insertId,method:d.received_method,amountCents:Number(d.received_cents)})]);await consumeOrderStock(c,d.order_id);await recordOrderEarning(c,d.order_id);await registrarVenda(c,r.insertId);return{receiptId:r.insertId,amountCents:Number(d.received_cents),method:d.received_method};
 }));}

export { acertarEntrega as settleDelivery };
