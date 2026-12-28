import { Router } from 'express';
import { pool as conexoes } from '../db/pool.js';
import { roles as papeis } from '../middleware/auth.js';
import { reportPeriod as periodoDoRelatorio } from '../core/reportPeriod.js';
import { deliveryHealth } from '../services/delivery.js';

function roteadorDoPainel() {
 const r=Router();
 r.get('/',papeis('MANAGER'),async(requisicao,resposta,proximo)=>{try{
  const [[clock]]=await conexoes.query(`SELECT DATE_FORMAT(CURRENT_DATE(),'%Y-%m-%d') today`);
  const intervalo=periodoDoRelatorio(requisicao.query,clock.today);
  // Os indicadores de vendas usam somente pedidos finalizados.
  // O período usa o mesmo fuso horário de finalized_at no banco.
  const [salesRows,previousRows,dailySales,topProducts]=await Promise.all([
   conexoes.execute(`SELECT COUNT(*) orders,COALESCE(SUM(total_cents),0) revenue_cents FROM orders WHERE status='FINALIZED' AND finalized_at>=? AND finalized_at<DATE_ADD(?,INTERVAL 1 DAY)`,[intervalo.from,intervalo.to]),
   conexoes.execute(`SELECT COUNT(*) orders,COALESCE(SUM(total_cents),0) revenue_cents FROM orders WHERE status='FINALIZED' AND finalized_at>=? AND finalized_at<DATE_ADD(?,INTERVAL 1 DAY)`,[intervalo.previousFrom,intervalo.previousTo]),
   conexoes.execute(`SELECT DATE_FORMAT(finalized_at,'%Y-%m-%d') day,COUNT(*) orders,COALESCE(SUM(total_cents),0) revenue_cents FROM orders WHERE status='FINALIZED' AND finalized_at>=? AND finalized_at<DATE_ADD(?,INTERVAL 1 DAY) GROUP BY DATE_FORMAT(finalized_at,'%Y-%m-%d') ORDER BY day`,[intervalo.from,intervalo.to]),
   conexoes.execute(`SELECT p.id,p.name,SUM(oi.quantity) selections FROM order_item_flavors f JOIN order_items oi ON oi.id=f.order_item_id JOIN orders o ON o.id=oi.order_id JOIN products p ON p.id=f.product_id WHERE o.status='FINALIZED' AND o.finalized_at>=? AND o.finalized_at<DATE_ADD(?,INTERVAL 1 DAY) GROUP BY p.id,p.name ORDER BY selections DESC,p.name LIMIT 8`,[intervalo.from,intervalo.to]),
  ]);
  const vendas=salesRows[0][0],anterior=previousRows[0][0];
  const [[queues]]=await conexoes.query(`SELECT SUM(status IN('WAITING','READY','IN_PROGRESS')) tasks,SUM(status='WAITING') blocked,MIN(CASE WHEN status IN('WAITING','READY','IN_PROGRESS') THEN created_at END) oldest_task FROM kds_tasks`);
  const [stationTimes]=await conexoes.query(`SELECT station,ROUND(AVG(TIMESTAMPDIFF(SECOND,COALESCE(started_at,created_at),completed_at))) avg_seconds,MAX(TIMESTAMPDIFF(SECOND,created_at,COALESCE(completed_at,NOW()))) max_seconds FROM kds_tasks WHERE created_at>=CURRENT_DATE() AND status='DONE' GROUP BY station`);
  const [productionPeriods]=await conexoes.execute(`SELECT t.station,COUNT(*) samples,
   ROUND(AVG(TIMESTAMPDIFF(SECOND,t.created_at,t.started_at))) wait_seconds,
   ROUND(AVG(TIMESTAMPDIFF(SECOND,t.started_at,t.completed_at))) prep_seconds
   FROM kds_tasks t JOIN orders o ON o.id=t.order_id
   WHERE t.created_at>=? AND t.created_at<DATE_ADD(?,INTERVAL 1 DAY)
   AND t.started_at IS NOT NULL AND t.completed_at IS NOT NULL AND o.status<>'CANCELLED'
   GROUP BY t.station`,[intervalo.from,intervalo.to]);
  const [[orderTimes]]=await conexoes.execute(`SELECT
   COUNT(*) samples,ROUND(AVG(TIMESTAMPDIFF(SECOND,created_at,delivered_at))) total_seconds,
   ROUND(AVG(CASE WHEN released_at IS NOT NULL THEN TIMESTAMPDIFF(SECOND,released_at,delivered_at) END)) delivery_seconds
   FROM orders WHERE created_at>=? AND created_at<DATE_ADD(?,INTERVAL 1 DAY)
   AND delivered_at IS NOT NULL AND status<>'CANCELLED'`,[intervalo.from,intervalo.to]);
  const [[ops]]=await conexoes.query(`SELECT SUM(status='EXPEDITION') expedition,SUM(channel IN('PICKUP','COUNTER','PHONE') AND status='RELEASED') pickups_ready FROM orders WHERE status NOT IN('FINALIZED','CANCELLED')`);
  const [[entrega]]=await conexoes.query(`SELECT SUM(status='WAITING') waiting,SUM(status='ASSIGNED') assigned,SUM(status='IN_ROUTE') in_route,SUM(status='SETTLEMENT_PENDING') settlement_pending FROM deliveries`);
  const [[fiscal]]=await conexoes.query(`SELECT SUM(status='PENDING') pending,SUM(status='REJECTED') rejected FROM fiscal_queue`);
  const [caixas]=await conexoes.query(`SELECT id,register_code,opened_at,opening_cents FROM cash_shifts WHERE status='OPEN' ORDER BY opened_at`);
  const cash=caixas[0];
  const [devices]=await conexoes.query(`SELECT device_type,device_id,last_seen_at,TIMESTAMPDIFF(SECOND,last_seen_at,NOW())<=90 active FROM device_heartbeats ORDER BY device_type,device_id`);
  const [oldest]=await conexoes.query(`SELECT o.id,o.channel,o.status,o.created_at,TIMESTAMPDIFF(MINUTE,o.created_at,NOW()) age_minutes,t.number table_number FROM orders o LEFT JOIN tables t ON t.id=o.table_id WHERE o.status NOT IN('FINALIZED','CANCELLED') ORDER BY o.created_at LIMIT 10`);
  const times=Object.fromEntries(stationTimes.map(x=>[x.station,{averageSeconds:Number(x.avg_seconds||0),maxSeconds:Number(x.max_seconds||0)}]));
  const revenueCents=Number(vendas.revenue_cents),previousRevenueCents=Number(anterior.revenue_cents),pedidos=Number(vendas.orders);
  resposta.json({
   period:intervalo,revenueCents,orders: pedidos,averageTicketCents:pedidos?Math.round(revenueCents/pedidos):0,
   previousRevenueCents,previousOrders:Number(anterior.orders),
   revenueChangePercent:previousRevenueCents>0?Math.round(10000*(revenueCents-previousRevenueCents)/previousRevenueCents)/100:null,
   dailySales:dailySales[0].map(x=>({day:x.day,orders:Number(x.orders),revenueCents:Number(x.revenue_cents)})),
   topProducts:topProducts[0].map(x=>({id:x.id,name:x.name,selections:Number(x.selections)})),
   queues:{tasks:Number(queues.tasks||0),blocked:Number(queues.blocked||0),oldestTask:queues.oldest_task},stationTimes:times,
   production:{stations:productionPeriods.map(x=>({station:x.station,samples:Number(x.samples),
    waitSeconds:x.wait_seconds==null?null:Number(x.wait_seconds),prepSeconds:x.prep_seconds==null?null:Number(x.prep_seconds)})),
    orderSamples:Number(orderTimes.samples),totalSeconds:orderTimes.total_seconds==null?null:Number(orderTimes.total_seconds),
    deliverySeconds:orderTimes.delivery_seconds==null?null:Number(orderTimes.delivery_seconds)},
   expedition:Number(ops.expedition||0),pickupsReady:Number(ops.pickups_ready||0),
   deliveries:{waiting:Number(entrega.waiting||0),assigned:Number(entrega.assigned||0),inRoute:Number(entrega.in_route||0),settlementPending:Number(entrega.settlement_pending||0)},
   fiscal:{pending:Number(fiscal.pending||0),rejected:Number(fiscal.rejected||0)},cash:{registers: caixas,open:!!cash,id:cash?.id||null,openedAt:cash?.opened_at||null},
   devices,oldestOrders:oldest,dependencies:deliveryHealth()
  });
 }catch(e){proximo(e)}});
 return r;
}

export { roteadorDoPainel as dashboardRouter };
