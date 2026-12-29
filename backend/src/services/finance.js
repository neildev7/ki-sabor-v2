import {recordSale as registrarVenda} from './receiptDocuments.js';
import {consumeOrderStock} from './ingredientStock.js';
import {recordOrderEarning} from './loyalty.js';
import {serviceCents as servicoEmCentavos,endVisitIfSettled as encerrarVisitaLiquidada} from './tableService.js';
import {checkShift as conferirTurno,assertOrderDesk as validarPostoDoPedido} from '../core/register.js';
import { tx as transacao } from '../db/pool.js';
import { fail as falhar } from '../core/errors.js';
import { assertCents as validarCentavos } from '../core/money.js';
import { withIdempotency as comIdempotencia } from '../core/idempotency.js';

async function abrirTurno(
  {register: caixa,expectedShift: turnoEsperado,userId: usuarioId,openingCents: aberturaEmCentavos,key: chave}
) {
  try{return await transacao(async c=>comIdempotencia(c,{scope:'CASH_OPEN',key: chave,payload:{register: caixa,openingCents: aberturaEmCentavos},userId: usuarioId},async()=>{
    const [[aberto]]=await c.execute(`SELECT id FROM cash_shifts WHERE register_code=? AND status='OPEN' FOR UPDATE`,[caixa]);
    if(aberto) falhar('SHIFT_CHANGED',409);
    const [r]=await c.execute(`INSERT INTO cash_shifts(register_code,opened_by,status,opening_cents,opened_at) VALUES(?,?,'OPEN',?,NOW())`,[caixa,usuarioId,validarCentavos(aberturaEmCentavos)]);
    await registrarAuditoria(c,usuarioId,'CASH_OPENED','CASH_SHIFT',r.insertId,{register: caixa,openingCents: aberturaEmCentavos});
    return {shiftId:r.insertId};
  }));}catch(e){if(e?.code==='ER_DUP_ENTRY')falhar('INVALID_INPUT',409);throw e;}
}

export { abrirTurno as openShift };

async function receberPedidos(
  {register: caixa,expectedShift: turnoEsperado,userId: usuarioId,orderIds: pedidosIds,parts: partes,key: chave,includeService: incluirServico}
) {
  return transacao(async c=>comIdempotencia(c,{scope:'PAYMENT',key: chave,payload:{register: caixa,orderIds: pedidosIds,parts: partes,includeService: incluirServico},userId: usuarioId},async()=>{
    const [[turno]]=await c.execute(`SELECT id FROM cash_shifts WHERE register_code=? AND status='OPEN' FOR UPDATE`,[caixa]);
    conferirTurno(turno,turnoEsperado);
    if(!Array.isArray(pedidosIds)||!pedidosIds.length||pedidosIds.length>50) falhar('INVALID_INPUT',400);
    const ids=[...new Set(pedidosIds.map(Number))];if(ids.length!==pedidosIds.length||ids.some(id=>!Number.isInteger(id)||id<=0))falhar('INVALID_INPUT',400);
    const [pedidos]=await c.query(`SELECT o.id,o.status,o.total_cents,o.table_id,o.channel,t.floor,t.group_id,o.service_declined FROM orders o LEFT JOIN tables t ON t.id=o.table_id WHERE o.id IN (${ids.map(()=>'?').join(',')}) ORDER BY o.id FOR UPDATE`,ids);
    if(pedidos.length!==ids.length||pedidos.some(o=>{if(['TABLE','ASSISTED'].includes(o.channel))return o.status!=='DELIVERED';if(['COUNTER','PHONE','PICKUP'].includes(o.channel))return o.status!=='RELEASED';return true;})) falhar('ORDER_NOT_PAYABLE',409);
    validarPostoDoPedido(pedidos,caixa);
    await assertSingleAccount(c,pedidos);
    const [alloc]=await c.query(`SELECT order_id,amount_cents FROM receipt_allocations WHERE order_id IN (${ids.map(()=>'?').join(',')}) ORDER BY order_id,receipt_id FOR UPDATE`,ids);
    const pago=new Map();for(const x of alloc)pago.set(Number(x.order_id),(pago.get(Number(x.order_id))||0)+Number(x.amount_cents));
    const subtotal=pedidos.reduce((s,o)=>s+Number(o.total_cents)-(pago.get(Number(o.id))||0),0);
    if(incluirServico!==undefined&&typeof incluirServico!=='boolean')falhar('INVALID_INPUT',400);
    if(incluirServico){
      if(pedidos.some(o=>!o.table_id||!['TABLE','ASSISTED'].includes(o.channel)))falhar('INVALID_INPUT',400);
      const [refused]=await c.execute(`SELECT o.id FROM orders o JOIN tables t ON t.id=o.table_id
        WHERE (t.id=? OR t.group_id=?) AND o.status NOT IN('CANCELLED','FINALIZED')
        AND o.service_declined=1 LIMIT 1 FOR UPDATE`,[pedidos[0].table_id,pedidos[0].group_id]);
      if(refused.length)falhar('ACCOUNT_CHANGED',409);
    }
    // A tarifa incide sobre o consumo original e só é cobrada na quitação.
    const consumoOriginal=pedidos.reduce((s,o)=>s+Number(o.total_cents),0);
    const tarifa=incluirServico?servicoEmCentavos(consumoOriginal):0;
    const valorDevido=subtotal+tarifa;
    if(valorDevido<=0) falhar('ORDER_NOT_PAYABLE',409);
    if(!Array.isArray(partes)||partes.length<1||partes.length>4)falhar('INVALID_INPUT',400);if(partes.some(p=>!p||typeof p.method!=='string'||!Number.isSafeInteger(p.amountCents)))falhar('INVALID_INPUT',400);const normalized=partes.map(p=>({method:String(p.method),amountCents:validarCentavos(Number(p.amountCents),1)}));
    const totalPago=normalized.reduce((s,p)=>s+p.amountCents,0);
    if(totalPago>valorDevido) falhar('INVALID_INPUT',400);
    if(!(totalPago===valorDevido)&&totalPago>subtotal) falhar('INVALID_INPUT',400);
    if(normalized.some(p=>!['CASH','PIX','CARD','OTHER'].includes(p.method))||new Set(normalized.map(p=>p.method)).size!==normalized.length) falhar('INVALID_INPUT',400);
    const quitacao=totalPago===valorDevido;
    const serviceCents=quitacao?tarifa:0;
    const [rr]=await c.execute(`INSERT INTO receipts(cash_shift_id,source,total_cents,service_cents,idempotency_key,created_at) VALUES(?,'COUNTER',?,?,?,NOW())`,[turno.id,totalPago,serviceCents,chave]);
    for(const p of normalized) await c.execute(`INSERT INTO receipt_parts(receipt_id,method,amount_cents) VALUES(?,?,?)`,[rr.insertId,p.method,p.amountCents]);
    if(quitacao){
      for(const o of pedidos){
        const restante=Number(o.total_cents)-(pago.get(Number(o.id))||0);
        await c.execute(`INSERT INTO receipt_allocations(receipt_id,order_id,amount_cents) VALUES(?,?,?)`,[rr.insertId,o.id,restante]);
        await c.execute(`INSERT INTO fiscal_queue(order_id,status,created_at) VALUES(?,'PENDING',NOW()) ON DUPLICATE KEY UPDATE order_id=order_id`,[o.id]);
        if(['COUNTER','PHONE','PICKUP'].includes(o.channel))await c.execute(`UPDATE orders SET status='FINALIZED',delivered_at=COALESCE(delivered_at,NOW()),finalized_at=NOW() WHERE id=?`,[o.id]);else await c.execute(`UPDATE orders SET status='FINALIZED',finalized_at=NOW() WHERE id=?`,[o.id]);
        await consumeOrderStock(c,o.id);
        await recordOrderEarning(c,o.id);
      }
      await encerrarVisitaLiquidada(c,pedidos[0].table_id);
    }else{
      // Pagamento parcial: quita apenas o saldo dos pedidos. A tarifa de serviço só é devida na quitação integral.
      // A ordem permanece DELIVERED, o estoque não é baixado e a visita continua aberta.
      let fundo=totalPago;
      for(const o of pedidos){
        if(fundo<=0)break;
        const restante=Number(o.total_cents)-(pago.get(Number(o.id))||0);
        if(restante<=0)continue;
        const alocar=Math.min(restante,fundo);
        await c.execute(`INSERT INTO receipt_allocations(receipt_id,order_id,amount_cents) VALUES(?,?,?)`,[rr.insertId,o.id,alocar]);
        fundo-=alocar;
      }
    }
    await registrarVenda(c,rr.insertId);
    await registrarAuditoria(c,usuarioId,'PAYMENT_RECORDED','RECEIPT',rr.insertId,{register: caixa,orderIds:ids,subtotalCents:subtotal,serviceCents,totalCents:totalPago,parts:normalized,quitacao});
    return {receiptId:rr.insertId,subtotalCents:subtotal,serviceCents,totalCents:totalPago,quitacao};
  }));
}

export { receberPedidos as payOrders };

async function registrarMovimentoDeCaixa(
  {register: caixa,expectedShift: turnoEsperado,userId: usuarioId,type: tipo,amountCents: valorEmCentavos,reason: motivo,key: chave}
) {
  return transacao(async c=>comIdempotencia(c,{scope:`CASH_${tipo}`,key: chave,payload:{register: caixa,type: tipo,amountCents: valorEmCentavos,reason: motivo},userId: usuarioId},async()=>{
    if(!['SUPPLY','WITHDRAWAL'].includes(tipo)) falhar('INVALID_INPUT',400);
    const valor=validarCentavos(Number(valorEmCentavos),1),why=String(motivo||'').trim().slice(0,200);
    if(why.length<3) falhar('INVALID_INPUT',400);
    const [[turno]]=await c.execute(`SELECT id FROM cash_shifts WHERE register_code=? AND status='OPEN' FOR UPDATE`,[caixa]);conferirTurno(turno,turnoEsperado);
    const [r]=await c.execute(`INSERT INTO cash_movements(cash_shift_id,type,amount_cents,reason,created_by,created_at) VALUES(?,?,?,?,?,NOW())`,[turno.id,tipo,valor,why,usuarioId]);
    await registrarAuditoria(c,usuarioId,`CASH_${tipo}`,'CASH_MOVEMENT',r.insertId,{register: caixa,amountCents:valor,reason:why});
    return {movementId:r.insertId};
  }));
}

export { registrarMovimentoDeCaixa as addCashMovement };

async function fecharTurno(
  {register: caixa,expectedShift: turnoEsperado,userId: usuarioId,countedCents,key: chave}
) {
  return transacao(async c=>comIdempotencia(c,{scope:'CASH_CLOSE',key: chave,payload:{register: caixa,countedCents},userId: usuarioId},async()=>{
    const counted=validarCentavos(Number(countedCents));
    const [[turno]]=await c.execute(`SELECT * FROM cash_shifts WHERE register_code=? AND status='OPEN' FOR UPDATE`,[caixa]);conferirTurno(turno,turnoEsperado);
    const [ativo]=await c.execute(`SELECT o.id FROM orders o LEFT JOIN tables t ON t.id=o.table_id
      WHERE o.status IN('CONFIRMED','PRODUCTION','EXPEDITION','RELEASED','DELIVERED')
        AND COALESCE(t.floor,'FRONT')=? ORDER BY o.id FOR UPDATE`,[caixa]);
    const [settle]=caixa==='FRONT'?await c.execute(`SELECT id FROM deliveries WHERE status='SETTLEMENT_PENDING' ORDER BY id FOR UPDATE`):[[]];
    if(ativo.length||settle.length) falhar('CASH_SHIFT_BLOCKED',409,{activeOrders:ativo.length,pendingSettlements:settle.length});
    const resumo=await calculateSummary(c,turno);
    const difference=counted-resumo.expectedCents;
    await c.execute(`UPDATE cash_shifts SET status='CLOSED',closed_at=NOW(),counted_cents=?,expected_cents=?,difference_cents=? WHERE id=?`,[counted,resumo.expectedCents,difference,turno.id]);
    await registrarAuditoria(c,usuarioId,'CASH_CLOSED','CASH_SHIFT',turno.id,{register: caixa,countedCents:counted,expectedCents:resumo.expectedCents,differenceCents:difference});
    return {shiftId:turno.id,countedCents:counted,expectedCents:resumo.expectedCents,differenceCents:difference,fiscalPending:resumo.fiscalPending};
  }));
}

export { fecharTurno as closeShift };

async function resumoDoTurno(caixa) {
  return transacao(async c=>{
    const [[s]]=await c.execute(`SELECT * FROM cash_shifts WHERE register_code=? AND status='OPEN' LIMIT 1`,[caixa]);
    if(!s) return {open:false};
    return {open:true,shift:s,...(await calculateSummary(c,s))};
  });
}

export { resumoDoTurno as shiftSummary };

async function historicoDeTurnos(caixa) {
  return transacao(async c=>{const [linhas]=await c.query(`SELECT cs.*,u.name opened_by_name FROM cash_shifts cs LEFT JOIN users u ON u.id=cs.opened_by WHERE cs.register_code=? ORDER BY cs.opened_at DESC,cs.id DESC LIMIT 20`,[caixa]);const [legado]=await c.query("SELECT cs.*,u.name opened_by_name FROM cash_shifts cs LEFT JOIN users u ON u.id=cs.opened_by WHERE cs.register_code='LEGACY' ORDER BY cs.opened_at DESC,cs.id DESC LIMIT 20");return {shifts:linhas,legacy: legado};});
}

export { historicoDeTurnos as shiftHistory };

async function assertSingleAccount(c,pedidos){
  const tableOrders=pedidos.filter(o=>o.table_id!=null),counter=pedidos.filter(o=>o.table_id==null);
  if(tableOrders.length&&counter.length) falhar('INVALID_INPUT',409);
  if(counter.length>1) falhar('INVALID_INPUT',409);
  const ids=[...new Set(tableOrders.map(o=>Number(o.table_id)))];
  if(ids.length<=1)return;
  const [mesas]=await c.query(`SELECT id,group_id FROM tables WHERE id IN (${ids.map(()=>'?').join(',')}) ORDER BY id FOR UPDATE`,ids);
  const grupos=new Set(mesas.map(t=>t.group_id).filter(Boolean));
  if(mesas.length!==ids.length||grupos.size!==1||mesas.some(t=>!t.group_id)) falhar('INVALID_INPUT',409);
}

async function calculateSummary(c,s){
  const [[vendas]]=await c.execute(`SELECT
    COALESCE(SUM(CASE WHEN rp.method='CASH' AND rec.source='COUNTER' THEN rp.amount_cents ELSE 0 END),0) cash_sales,
    COALESCE(SUM(CASE WHEN rp.method='PIX' THEN rp.amount_cents ELSE 0 END),0) pix_sales,
    COALESCE(SUM(CASE WHEN rp.method='CARD' THEN rp.amount_cents ELSE 0 END),0) card_sales,
    COALESCE(SUM(CASE WHEN rp.method='OTHER' THEN rp.amount_cents ELSE 0 END),0) other_sales
    FROM receipts rec JOIN receipt_parts rp ON rp.receipt_id=rec.id WHERE rec.cash_shift_id=?`,[s.id]);
  const [[movements]]=await c.execute(`SELECT COALESCE(SUM(CASE WHEN type IN('SUPPLY','COURIER_CASH') THEN amount_cents WHEN type='WITHDRAWAL' THEN -amount_cents ELSE 0 END),0) net FROM cash_movements WHERE cash_shift_id=?`,[s.id]);
  const [recent]=await c.execute(`SELECT type,amount_cents,reason,created_at FROM cash_movements WHERE cash_shift_id=? ORDER BY created_at DESC LIMIT 30`,[s.id]);
  const [[fiscal]]=await c.execute(`SELECT COUNT(DISTINCT fq.order_id) n FROM fiscal_queue fq JOIN receipt_allocations ra ON ra.order_id=fq.order_id JOIN receipts r ON r.id=ra.receipt_id WHERE r.cash_shift_id=? AND fq.status IN('PENDING','REJECTED')`,[s.id]);
  const [[servico]]=await c.execute('SELECT COALESCE(SUM(service_cents),0) total FROM receipts WHERE cash_shift_id=?',[s.id]);
  return {sales: vendas,serviceCents:Number(servico.total),expectedCents:Number(s.opening_cents)+Number(vendas.cash_sales)+Number(movements.net),movements:recent,fiscalPending:Number(fiscal.n)};
}
async function registrarAuditoria(c,usuarioId,acao,entityType,entityId,dados){await c.execute(`INSERT INTO audit_log(user_id,action,entity_type,entity_id,data_json,created_at) VALUES(?,?,?,?,?,NOW())`,[usuarioId,acao,entityType,String(entityId),JSON.stringify(dados)]);}
