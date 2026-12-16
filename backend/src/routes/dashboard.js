import { Router } from 'express';
import { pool } from '../db/pool.js';
import { roles } from '../middleware/auth.js';
import { reportPeriod } from '../core/reportPeriod.js';
import { deliveryHealth } from '../services/delivery.js';

export function dashboardRouter(){
 const r=Router();
 r.get('/',roles('MANAGER'),async(req,res,next)=>{try{
  const [[clock]]=await pool.query(`SELECT DATE_FORMAT(CURRENT_DATE(),'%Y-%m-%d') today`);
  const range=reportPeriod(req.query,clock.today);
  // Only finalized/paid orders contribute. Cancelled and still-open orders do not.
  // The time bounds use the same database timezone as finalized_at.
  const [salesRows,previousRows,dailySales,topProducts]=await Promise.all([
   pool.execute(`SELECT COUNT(*) orders,COALESCE(SUM(total_cents),0) revenue_cents FROM orders WHERE status='FINALIZED' AND finalized_at>=? AND finalized_at<DATE_ADD(?,INTERVAL 1 DAY)`,[range.from,range.to]),
   pool.execute(`SELECT COUNT(*) orders,COALESCE(SUM(total_cents),0) revenue_cents FROM orders WHERE status='FINALIZED' AND finalized_at>=? AND finalized_at<DATE_ADD(?,INTERVAL 1 DAY)`,[range.previousFrom,range.previousTo]),
   pool.execute(`SELECT DATE_FORMAT(finalized_at,'%Y-%m-%d') day,COUNT(*) orders,COALESCE(SUM(total_cents),0) revenue_cents FROM orders WHERE status='FINALIZED' AND finalized_at>=? AND finalized_at<DATE_ADD(?,INTERVAL 1 DAY) GROUP BY DATE_FORMAT(finalized_at,'%Y-%m-%d') ORDER BY day`,[range.from,range.to]),
   pool.execute(`SELECT p.id,p.name,SUM(oi.quantity) selections FROM order_item_flavors f JOIN order_items oi ON oi.id=f.order_item_id JOIN orders o ON o.id=oi.order_id JOIN products p ON p.id=f.product_id WHERE o.status='FINALIZED' AND o.finalized_at>=? AND o.finalized_at<DATE_ADD(?,INTERVAL 1 DAY) GROUP BY p.id,p.name ORDER BY selections DESC,p.name LIMIT 8`,[range.from,range.to]),
  ]);
  const sales=salesRows[0][0],previous=previousRows[0][0];
  const [[queues]]=await pool.query(`SELECT SUM(status IN('WAITING','READY','IN_PROGRESS')) tasks,SUM(status='WAITING') blocked,MIN(CASE WHEN status IN('WAITING','READY','IN_PROGRESS') THEN created_at END) oldest_task FROM kds_tasks`);
  const [stationTimes]=await pool.query(`SELECT station,ROUND(AVG(TIMESTAMPDIFF(SECOND,COALESCE(started_at,created_at),completed_at))) avg_seconds,MAX(TIMESTAMPDIFF(SECOND,created_at,COALESCE(completed_at,NOW()))) max_seconds FROM kds_tasks WHERE created_at>=CURRENT_DATE() AND status='DONE' GROUP BY station`);
  const [[ops]]=await pool.query(`SELECT SUM(status='EXPEDITION') expedition,SUM(channel IN('PICKUP','COUNTER','PHONE') AND status='RELEASED') pickups_ready FROM orders WHERE status NOT IN('FINALIZED','CANCELLED')`);
  const [[delivery]]=await pool.query(`SELECT SUM(status='WAITING') waiting,SUM(status='ASSIGNED') assigned,SUM(status='IN_ROUTE') in_route,SUM(status='SETTLEMENT_PENDING') settlement_pending FROM deliveries`);
  const [[fiscal]]=await pool.query(`SELECT SUM(status='PENDING') pending,SUM(status='REJECTED') rejected FROM fiscal_queue`);
  const [registers]=await pool.query(`SELECT id,register_code,opened_at,opening_cents FROM cash_shifts WHERE status='OPEN' ORDER BY opened_at`);
  const cash=registers[0];
  const [devices]=await pool.query(`SELECT device_type,device_id,last_seen_at,TIMESTAMPDIFF(SECOND,last_seen_at,NOW())<=90 active FROM device_heartbeats ORDER BY device_type,device_id`);
  const [oldest]=await pool.query(`SELECT o.id,o.channel,o.status,o.created_at,TIMESTAMPDIFF(MINUTE,o.created_at,NOW()) age_minutes,t.number table_number FROM orders o LEFT JOIN tables t ON t.id=o.table_id WHERE o.status NOT IN('FINALIZED','CANCELLED') ORDER BY o.created_at LIMIT 10`);
  const times=Object.fromEntries(stationTimes.map(x=>[x.station,{averageSeconds:Number(x.avg_seconds||0),maxSeconds:Number(x.max_seconds||0)}]));
  const revenueCents=Number(sales.revenue_cents),previousRevenueCents=Number(previous.revenue_cents),orders=Number(sales.orders);
  res.json({
   period:range,revenueCents,orders,averageTicketCents:orders?Math.round(revenueCents/orders):0,
   previousRevenueCents,previousOrders:Number(previous.orders),
   revenueChangePercent:previousRevenueCents>0?Math.round(10000*(revenueCents-previousRevenueCents)/previousRevenueCents)/100:null,
   dailySales:dailySales[0].map(x=>({day:x.day,orders:Number(x.orders),revenueCents:Number(x.revenue_cents)})),
   topProducts:topProducts[0].map(x=>({id:x.id,name:x.name,selections:Number(x.selections)})),
   queues:{tasks:Number(queues.tasks||0),blocked:Number(queues.blocked||0),oldestTask:queues.oldest_task},stationTimes:times,
   expedition:Number(ops.expedition||0),pickupsReady:Number(ops.pickups_ready||0),
   deliveries:{waiting:Number(delivery.waiting||0),assigned:Number(delivery.assigned||0),inRoute:Number(delivery.in_route||0),settlementPending:Number(delivery.settlement_pending||0)},
   fiscal:{pending:Number(fiscal.pending||0),rejected:Number(fiscal.rejected||0)},cash:{registers,open:!!cash,id:cash?.id||null,openedAt:cash?.opened_at||null},
   devices,oldestOrders:oldest,dependencies:deliveryHealth()
  });
 }catch(e){next(e)}});
 return r;
}
