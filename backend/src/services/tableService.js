import {tx as transacao} from '../db/pool.js';
import {sha256} from '../core/security.js';
import {fail as falhar} from '../core/errors.js';

function servicoEmCentavos(subtotal) {
  return Math.round(subtotal/10);
}

export { servicoEmCentavos as serviceCents };

async function preferenciaDeServico({session: sessao,number: numero,register: caixa,body: corpo}) {
  const {includeService: incluirServico,orderIds: pedidosIds}=corpo||{};
  if(typeof incluirServico!=='boolean'||!Array.isArray(pedidosIds)||!pedidosIds.length)falhar('INVALID_INPUT',400);
  return transacao(async c=>{
    let mesa;
    if(caixa){
      [[mesa]]=await c.execute('SELECT id,group_id,floor FROM tables WHERE active=1 AND number=? FOR UPDATE',[numero]);
      if(mesa?.floor!==caixa)falhar('WRONG_REGISTER',409);
    }else{
      if(!sessao)falhar('TABLE_NOT_FOUND',404);
      [[mesa]]=await c.execute('SELECT t.id,t.group_id FROM table_sessions s JOIN tables t ON t.id=s.table_id WHERE t.active=1 AND s.token_hash=? AND s.expires_at>NOW() FOR UPDATE',[sha256(sessao)]);
    }
    if(!mesa)falhar('TABLE_NOT_FOUND',404);
    const [pedidos]=await c.execute(`SELECT o.id FROM orders o JOIN tables t ON t.id=o.table_id
      WHERE (t.id=? OR t.group_id=?) AND t.active=1 AND o.status NOT IN ('CANCELLED','FINALIZED')
      ORDER BY o.id FOR UPDATE`,[mesa.id,mesa.group_id]);
    const ids=new Set(pedidosIds.map(Number));
    if(pedidos.length!==pedidosIds.length||pedidos.some(o=>!ids.has(Number(o.id))))falhar('ACCOUNT_CHANGED',409);
    await c.query('UPDATE orders SET service_declined=? WHERE id IN (?)',[incluirServico?0:1,pedidos.map(o=>o.id)]);
    return {includeService: incluirServico};
  });
}

export { preferenciaDeServico as servicePreference };

// A última venda encerrada termina a visita de todo o grupo de mesas.
async function encerrarVisitaLiquidada(c, mesaId) {
 if(!mesaId)return;
 const [[mesa]]=await c.execute('SELECT id,group_id FROM tables WHERE id=? FOR UPDATE',[mesaId]);
 if(!mesa)return;
 const [grupo]=mesa.group_id?await c.execute('SELECT id FROM tables WHERE group_id=? ORDER BY id FOR UPDATE',[mesa.group_id]):[[mesa]];
 const ids=grupo.map(t=>t.id);
 const [pendente]=await c.query("SELECT id FROM orders WHERE table_id IN (?) AND status NOT IN ('FINALIZED','CANCELLED') LIMIT 1 FOR UPDATE",[ids]);
 if(pendente.length)return;
 await c.query('UPDATE table_visits SET closed_at=NOW() WHERE table_id IN (?) AND closed_at IS NULL',[ids]);
 await c.query('DELETE FROM table_admissions WHERE table_id IN (?)',[ids]);
 await c.query('DELETE FROM table_sessions WHERE table_id IN (?)',[ids]);
}

export { encerrarVisitaLiquidada as endVisitIfSettled };
