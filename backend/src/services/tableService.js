import {tx} from '../db/pool.js';
import {sha256} from '../core/security.js';
import {fail} from '../core/errors.js';

export function serviceCents(subtotal){
  return Math.round(subtotal/10);
}

export async function servicePreference({session,number,register,body}){
  const {includeService,orderIds}=body||{};
  if(typeof includeService!=='boolean'||!Array.isArray(orderIds)||!orderIds.length)fail('INVALID_INPUT',400);
  return tx(async c=>{
    let table;
    if(register){
      [[table]]=await c.execute('SELECT id,group_id,floor FROM tables WHERE active=1 AND number=? FOR UPDATE',[number]);
      if(table?.floor!==register)fail('WRONG_REGISTER',409);
    }else{
      if(!session)fail('TABLE_NOT_FOUND',404);
      [[table]]=await c.execute('SELECT t.id,t.group_id FROM table_sessions s JOIN tables t ON t.id=s.table_id WHERE t.active=1 AND s.token_hash=? AND s.expires_at>NOW() FOR UPDATE',[sha256(session)]);
    }
    if(!table)fail('TABLE_NOT_FOUND',404);
    const [orders]=await c.execute(`SELECT o.id FROM orders o JOIN tables t ON t.id=o.table_id
      WHERE (t.id=? OR t.group_id=?) AND t.active=1 AND o.status NOT IN ('CANCELLED','FINALIZED')
      ORDER BY o.id FOR UPDATE`,[table.id,table.group_id]);
    const ids=new Set(orderIds.map(Number));
    if(orders.length!==orderIds.length||orders.some(o=>!ids.has(Number(o.id))))fail('ACCOUNT_CHANGED',409);
    await c.query('UPDATE orders SET service_declined=? WHERE id IN (?)',[includeService?0:1,orders.map(o=>o.id)]);
    return {includeService};
  });
}
// A última venda encerrada termina a visita de todo o grupo de mesas.
export async function endVisitIfSettled(c,tableId){
 if(!tableId)return;
 const [[table]]=await c.execute('SELECT id,group_id FROM tables WHERE id=? FOR UPDATE',[tableId]);
 if(!table)return;
 const [group]=table.group_id?await c.execute('SELECT id FROM tables WHERE group_id=? ORDER BY id FOR UPDATE',[table.group_id]):[[table]];
 const ids=group.map(t=>t.id);
 const [pending]=await c.query("SELECT id FROM orders WHERE table_id IN (?) AND status NOT IN ('FINALIZED','CANCELLED') LIMIT 1 FOR UPDATE",[ids]);
 if(pending.length)return;
 await c.query('DELETE FROM table_admissions WHERE table_id IN (?)',[ids]);
 await c.query('DELETE FROM table_sessions WHERE table_id IN (?)',[ids]);
}
