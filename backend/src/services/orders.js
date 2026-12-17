import { tx } from '../db/pool.js';
import { fail } from '../core/errors.js';
import { randomToken,sha256,encryptJson,decryptJson } from '../core/security.js';
import { withIdempotency } from '../core/idempotency.js';
import { computePizzaPrice,computeOrderTotal } from '../core/pricing.js';
import { isWithinSchedule } from '../core/schedule.js';
import { productionPlan } from '../core/production.js';
import { assertHalfHalfEnabled } from '../core/halfHalf.js';
import { normalizeOrderItemInput } from '../core/orderInput.js';
import { asObject,positiveInteger } from '../core/input.js';
import { verifyDeliveryQuoteToken,tableDeliveryChannel } from '../core/deliveryQuote.js';

export async function createTableOrder({tableSession,payload,idempotencyKey,dataKey,previousDataKey=''}){
 payload=asObject(payload);
 return tx(async c=>withIdempotency(c,{scope:'ORDER_CREATE',key:idempotencyKey,payload:{tableSessionHash:sha256(String(tableSession||'')),items:payload.items},...orderIdempotencyPolicy(dataKey,previousDataKey)},async()=>{
  const [[table]]=await c.execute("SELECT t.id,t.number,t.active,s.expires_at FROM table_sessions s JOIN tables t ON t.id=s.table_id WHERE s.token_hash=? FOR UPDATE",[sha256(tableSession)]);
  if(!table||!table.active||new Date(table.expires_at)<=new Date())fail('TABLE_NOT_FOUND',404);
  const [[pause]]=await c.execute("SELECT value_json FROM settings WHERE setting_key='operation'");
  const op=parse(pause?.value_json)||{};
  if(op.pauseQr)fail('TABLE_QR_PAUSED',409);
  if(op.tableOrderEnabled!==true)fail('TABLE_ORDER_DISABLED',409);
  await assertChannelOpen(c,'QR');
  const built=await buildItems(c,payload.items),total=computeOrderTotal(built.items);
  if(payload.expectedTotalCents!=null&&payload.expectedTotalCents!==total)fail('PRICE_CHANGED',409);
  const tracking=randomToken(32),trackingHash=sha256(tracking),trackingCipher=encryptJson({token:tracking},dataKey);
  const [r]=await c.execute("INSERT INTO orders(channel,table_id,status,total_cents,tracking_hash,tracking_cipher,created_at) VALUES('TABLE',?,'CONFIRMED',?,?,?,NOW())",[table.id,total,trackingHash,trackingCipher]);
  await persistItems(c,r.insertId,built.items);
  await audit(c,null,'ORDER_CREATED','ORDER',r.insertId,{channel:'TABLE',tableNumber:table.number,total});
  return{orderId:r.insertId,trackingToken:tracking,totalCents:total};
 }));
}

export async function buildItems(c,items){
 if(!Array.isArray(items)||!items.length||items.length>30)fail('INVALID_INPUT',400);
 const out=[];
 for(const src of items){
  const {ids,sizeCode,quantity,notes,crustId,sliceCounts,serviceTiming}=normalizeOrderItemInput(src);
  const [found]=await c.query('SELECT id,name,price_cents,kind,half_half_enabled,station,requires_prep,available FROM products WHERE id IN ('+ids.map(()=>'?').join(',')+')',ids);
  if(found.length!==ids.length||found.some(x=>!x.available))fail('PRODUCT_UNAVAILABLE',409);
  const byId=new Map(found.map(f=>[Number(f.id),f])),rows=ids.map(id=>byId.get(id));
  if(serviceTiming==='NOW'&&rows.some(row=>row.station!=='BAR'))fail('INVALID_INPUT',400);
  assertHalfHalfEnabled(rows);
  const pizza=rows.every(row=>row.station==='PIZZAIOLO');
  if(!pizza && (sizeCode!=='G'||rows.length!==1))fail('SIZE_UNAVAILABLE',409);
  const [[configuredSize]]=await c.execute('SELECT slices_count,discount_cents FROM global_sizes WHERE code=? AND active=1',[sizeCode]);
  if(!configuredSize)fail('SIZE_UNAVAILABLE',409);
  const totalSlices=Number(configuredSize.slices_count);
  if(!Number.isInteger(totalSlices)||totalSlices<1||totalSlices>32)fail('INVALID_INPUT',409);
  const portions=sliceCounts||(ids.length===1?[totalSlices]:[Math.ceil(totalSlices/2),Math.floor(totalSlices/2)]);
  if(portions.length!==ids.length||portions.some(n=>!Number.isInteger(n)||n<1)||portions.reduce((a,b)=>a+b,0)!==totalSlices)fail('INVALID_INPUT',400);
  const sizes={};
  for(const f of rows){
   const [s]=await c.execute('SELECT gs.code size_code,COALESCE(ps.extra_cents,gs.extra_cents) extra_cents,(gs.active=1 AND COALESCE(ps.available,1)=1) available FROM global_sizes gs LEFT JOIN product_sizes ps ON ps.product_id=? AND ps.size_code=gs.code WHERE gs.code=?',[f.id,sizeCode]);
   sizes[String(f.id)]={[sizeCode]:s[0]?{extraCents:s[0].extra_cents,available:!!s[0].available}:null};
  }
  let crust=null;
  if(crustId!==null){
   if(rows.some(row=>row.station!=='PIZZAIOLO'))fail('INVALID_INPUT',400);
   const [[row]]=await c.execute('SELECT id,name,price_cents,active FROM crust_options WHERE id=?',[crustId]);
   if(!row||!row.active)fail('PRODUCT_UNAVAILABLE',409);
   crust={id:Number(row.id),name:row.name,priceCents:Number(row.price_cents)};
  }
  const priced=computePizzaPrice({flavors:rows.map(f=>({id:f.id,basePriceCents:f.price_cents,kind:f.kind})),sizeCode,sizesByFlavor:sizes,quantity,discountCents:pizza?Number(configuredSize.discount_cents):0,crustCents:crust?.priceCents||0});
  out.push({quantity,sizeCode,unitCents:priced.unitCents,totalCents:priced.totalCents,notes,crust,serviceTiming,flavors:rows.map((f,i)=>({...f,position:i+1,sliceCount:portions[i]}))});
 }
 return{items:out};
}

export async function createPickupOrder({payload,idempotencyKey,dataKey,previousDataKey='',entrySource=null}){
 payload=asObject(payload);
 return tx(async c=>withIdempotency(c,{scope:'PICKUP_ORDER_CREATE',key:idempotencyKey,payload,...orderIdempotencyPolicy(dataKey,previousDataKey)},async()=>{
  const [[setting]]=await c.execute("SELECT value_json FROM settings WHERE setting_key='operation'");
  const op=parse(setting?.value_json)||{};
  if(op.pausePickup!==false)fail('MENU_CLOSED',409);
  await assertChannelOpen(c,'PICKUP');
  const phone=String(payload.customerPhone||'').replace(/\D/g,'');
  if(!String(payload.customerName||'').trim()||phone.length<10||phone.length>13)fail('INVALID_INPUT',400);
  const built=await buildItems(c,payload.items),total=computeOrderTotal(built.items);
  if(payload.expectedTotalCents!=null&&payload.expectedTotalCents!==total)fail('PRICE_CHANGED',409);
  const tracking=randomToken(32),trackingHash=sha256(tracking),trackingCipher=encryptJson({token:tracking},dataKey);
  const [r]=await c.execute("INSERT INTO orders(channel,entry_source,status,total_cents,customer_name,customer_phone,tracking_hash,tracking_cipher,created_at) VALUES('PICKUP',?,'CONFIRMED',?,?,?,?,?,NOW())",[entrySource,total,String(payload.customerName).slice(0,120),phone,trackingHash,trackingCipher]);
  await persistItems(c,r.insertId,built.items);
  await audit(c,null,'PICKUP_ORDER_CREATED','ORDER',r.insertId,{total});
  return{orderId:r.insertId,trackingToken:tracking,totalCents:total};
 }));
}

export async function createAssistedOrder({register=null,tableNumber,payload,userId,idempotencyKey,dataKey,previousDataKey=''}){
 payload=asObject(payload);tableNumber=positiveInteger(tableNumber);
 return tx(async c=>withIdempotency(c,{scope:'ASSISTED_ORDER_CREATE',key:idempotencyKey,payload:{tableNumber,items:payload.items},userId,...orderIdempotencyPolicy(dataKey,previousDataKey)},async()=>{
  const [[table]]=await c.execute('SELECT id,number,active,floor FROM tables WHERE number=? FOR UPDATE',[tableNumber]);
  if(!table||!table.active)fail('TABLE_NOT_FOUND',404);
  if(register&&register!==table.floor)fail('WRONG_REGISTER',409);
  const built=await buildItems(c,payload.items),total=computeOrderTotal(built.items);
  if(payload.expectedTotalCents!=null&&payload.expectedTotalCents!==total)fail('PRICE_CHANGED',409);
  const tracking=randomToken(32),trackingHash=sha256(tracking),trackingCipher=encryptJson({token:tracking},dataKey);
  const [r]=await c.execute("INSERT INTO orders(channel,table_id,status,total_cents,tracking_hash,tracking_cipher,created_at) VALUES('ASSISTED',?,'CONFIRMED',?,?,?,NOW())",[table.id,total,trackingHash,trackingCipher]);
  await persistItems(c,r.insertId,built.items);
  await audit(c,userId,'ASSISTED_ORDER_CREATED','ORDER',r.insertId,{tableNumber:table.number,total});
  return{orderId:r.insertId,totalCents:total,trackingToken:tracking};
 }));
}

export async function createDeliveryOrder({quoteToken,payload,idempotencyKey,dataKey,previousDataKey='',quoteSecret,entrySource=null}){
 payload=asObject(payload);
 const {quoteId}=verifyDeliveryQuoteToken(quoteToken,quoteSecret);
 return tx(async c=>withIdempotency(c,{scope:'DELIVERY_ORDER_CREATE',key:idempotencyKey,payload:{quoteId,...payload},...orderIdempotencyPolicy(dataKey,previousDataKey)},async()=>{
  const [[setting]]=await c.execute("SELECT value_json FROM settings WHERE setting_key='operation' FOR UPDATE");
  const op=parse(setting?.value_json)||{};
  if(op.pauseDelivery!==false)fail('MENU_CLOSED',409);
  await assertChannelOpen(c,'DELIVERY');
  const [[q]]=await c.execute('SELECT * FROM delivery_quotes WHERE id=? AND quote_hash=? FOR UPDATE',[quoteId,sha256(quoteToken)]);
  if(!q||q.used_at||new Date(q.expires_at)<=new Date())fail(q?.used_at?'QUOTE_USED':'INVALID_QUOTE',409);
  const phone=String(payload.customerPhone||'').replace(/\D/g,'');
  if(!String(payload.customerName||'').trim()||phone.length<10||phone.length>13)fail('INVALID_INPUT',400);
  const built=await buildItems(c,payload.items),total=computeOrderTotal(built.items,Number(q.fee_cents));
  if(payload.expectedTotalCents!=null&&payload.expectedTotalCents!==total)fail('PRICE_CHANGED',409);
  const tracking=randomToken(32),trackingHash=sha256(tracking),trackingCipher=encryptJson({token:tracking},dataKey);
  const [r]=await c.execute("INSERT INTO orders(channel,entry_source,status,total_cents,customer_name,customer_phone,address_cipher,tracking_hash,tracking_cipher,created_at) VALUES('DELIVERY',?,'CONFIRMED',?,?,?,?,?,?,NOW())",[entrySource,total,String(payload.customerName).slice(0,120),phone,q.address_cipher,trackingHash,trackingCipher]);
  await persistItems(c,r.insertId,built.items);
  await c.execute('UPDATE delivery_quotes SET used_at=NOW(),address_cipher=NULL WHERE id=?',[q.id]);
  await audit(c,null,'DELIVERY_ORDER_CREATED','ORDER',r.insertId,{total,distanceMeters:q.distance_meters,feeCents:q.fee_cents});
  return{orderId:r.insertId,trackingToken:tracking,totalCents:total};
 }));
}

export async function createCounterOrder({channel,payload,userId,dataKey,previousDataKey='',idempotencyKey}){
 payload=asObject(payload);
 const normalized=['COUNTER','PHONE','PICKUP'].includes(channel)?channel:null;
 if(!normalized)fail('INVALID_INPUT',400);
 return tx(async c=>withIdempotency(c,{scope:'COUNTER_ORDER_CREATE',key:idempotencyKey,payload:{channel:normalized,customerName:payload.customerName,customerPhone:payload.customerPhone,items:payload.items},userId,...orderIdempotencyPolicy(dataKey,previousDataKey)},async()=>{
  if(normalized==='PICKUP'){
   const [[setting]]=await c.execute("SELECT value_json FROM settings WHERE setting_key='operation' FOR UPDATE");
   const op=parse(setting?.value_json)||{};
   if(op.pausePickup)fail('MENU_CLOSED',409);
   await assertChannelOpen(c,'PICKUP');
  }
  const phone=String(payload.customerPhone||'').replace(/\D/g,''),name=String(payload.customerName||'').trim().slice(0,120);
  if(normalized==='PHONE'&&(!name||phone.length<10||phone.length>13))fail('INVALID_INPUT',400);
  const built=await buildItems(c,payload.items),total=computeOrderTotal(built.items);
  if(payload.expectedTotalCents!=null&&payload.expectedTotalCents!==total)fail('PRICE_CHANGED',409);
  const tracking=randomToken(32),trackingHash=sha256(tracking),trackingCipher=encryptJson({token:tracking},dataKey);
  const [r]=await c.execute("INSERT INTO orders(channel,status,total_cents,customer_name,customer_phone,tracking_hash,tracking_cipher,created_at) VALUES(?,'CONFIRMED',?,?,?,?,?,NOW())",[normalized,total,name||null,phone||null,trackingHash,trackingCipher]);
  await persistItems(c,r.insertId,built.items);
  await audit(c,userId,'COUNTER_ORDER_CREATED','ORDER',r.insertId,{channel:normalized,total});
  return{orderId:r.insertId,totalCents:total,trackingToken:tracking};
 }));
}

async function persistItems(c,orderId,items){
 for(const item of items){
  const [ir]=await c.execute("INSERT INTO order_items(order_id,quantity,size_code,crust_option_id,unit_cents,crust_cents,total_cents,notes,service_timing,service_status) VALUES(?,?,?,?,?,?,?,?,?,'WAITING')",[orderId,item.quantity,item.sizeCode,item.crust?.id||null,item.unitCents,item.crust?.priceCents||0,item.totalCents,item.notes||null,item.serviceTiming]);
  for(const f of item.flavors)await c.execute('INSERT INTO order_item_flavors(order_item_id,product_id,position,slice_count) VALUES(?,?,?,?)',[ir.insertId,f.id,f.position,f.sliceCount]);
  await createTasks(c,orderId,ir.insertId,item);
 }
}

async function createTasks(c,orderId,itemId,item){
 const {makeStation,needsPrep}=productionPlan(item.flavors);let prepId=null;
 if(needsPrep){const [p]=await c.execute("INSERT INTO kds_tasks(order_id,order_item_id,station,status,task_type,priority,created_at) VALUES(?,?,'KITCHEN','READY','PREP',0,NOW())",[orderId,itemId]);prepId=p.insertId;}
 await c.execute("INSERT INTO kds_tasks(order_id,order_item_id,station,status,task_type,depends_on_task_id,priority,created_at) VALUES(?,?,?,?,'MAKE',?,0,NOW())",[orderId,itemId,makeStation,needsPrep?'WAITING':'READY',prepId]);
}

export async function completeTask({taskId,userId}){
 return tx(async c=>{
  const [[hint]]=await c.execute('SELECT order_id FROM kds_tasks WHERE id=?',[taskId]);if(!hint)fail('INVALID_INPUT',404);
  await c.execute('SELECT id FROM orders WHERE id=? FOR UPDATE',[hint.order_id]);
  const [[t]]=await c.execute('SELECT * FROM kds_tasks WHERE id=? FOR UPDATE',[taskId]);
  if(!t)fail('INVALID_INPUT',404);
  if(t.status==='WAITING')fail('KDS_DEPENDENCY',409);
  if(!['READY','IN_PROGRESS'].includes(t.status))fail('INVALID_INPUT',409);
  await c.execute("UPDATE kds_tasks SET status='DONE',completed_at=NOW(),completed_by=? WHERE id=?",[userId,taskId]);
  await c.execute("UPDATE kds_tasks SET status='READY' WHERE depends_on_task_id=? AND status='WAITING'",[taskId]);
  await markReadyNowItem(c,t.order_item_id);
  const [left]=await c.execute("SELECT id FROM kds_tasks WHERE order_id=? AND status<>'DONE' FOR UPDATE",[t.order_id]);
  if(left.length===0){
   const [undelivered]=await c.execute("SELECT id FROM order_items WHERE order_id=? AND service_status<>'DELIVERED' FOR UPDATE",[t.order_id]);
   if(undelivered.length===0)await c.execute("UPDATE orders SET status='DELIVERED',delivered_at=COALESCE(delivered_at,NOW()) WHERE id=? AND status NOT IN('CANCELLED','FINALIZED')",[t.order_id]);
   else await c.execute("UPDATE orders SET status='EXPEDITION' WHERE id=? AND status NOT IN('CANCELLED','FINALIZED')",[t.order_id]);
  }
  await audit(c,userId,'KDS_TASK_DONE','KDS_TASK',taskId,{});
  return{ok:true};
 });
}

async function markReadyNowItem(c,itemId){
 const [[item]]=await c.execute('SELECT id,service_timing,service_status FROM order_items WHERE id=? FOR UPDATE',[itemId]);
 if(!item||item.service_timing!=='NOW'||item.service_status!=='WAITING')return false;
 const [remaining]=await c.execute("SELECT id FROM kds_tasks WHERE order_item_id=? AND status<>'DONE' FOR UPDATE",[itemId]);
 if(remaining.length)return false;
 await c.execute("UPDATE order_items SET service_status='READY',service_ready_at=NOW() WHERE id=? AND service_status='WAITING'",[itemId]);
 return true;
}

export async function releaseExpedition({orderId,userId}){
 return tx(async c=>{
  const [[o]]=await c.execute('SELECT id,status,channel FROM orders WHERE id=? FOR UPDATE',[orderId]);
  if(!o)fail('INVALID_INPUT',404);
  if(o.status!=='EXPEDITION')fail('INVALID_INPUT',409);
  const [[remaining]]=await c.execute("SELECT COUNT(*) n FROM order_items oi LEFT JOIN expedition_checks ec ON ec.order_item_id=oi.id AND ec.checked=1 WHERE oi.order_id=? AND NOT(oi.service_timing='NOW' AND oi.service_status='DELIVERED') AND ec.id IS NULL",[orderId]);
  if(Number(remaining.n)>0)fail('EXPEDITION_REQUIRED',409);
  await c.execute("UPDATE orders SET status='RELEASED',released_at=NOW() WHERE id=?",[orderId]);
  await c.execute("UPDATE order_items SET service_status='READY',service_ready_at=COALESCE(service_ready_at,NOW()) WHERE order_id=? AND service_status='WAITING'",[orderId]);
  if(o.channel==='DELIVERY')await c.execute("INSERT INTO deliveries(order_id,status) VALUES(?,'WAITING') ON DUPLICATE KEY UPDATE order_id=order_id",[orderId]);
  await audit(c,userId,'EXPEDITION_RELEASED','ORDER',orderId,{});
  return{ok:true};
 });
}

export async function confirmServiceItemDelivery({itemId,userId,register=null}){
 itemId=positiveInteger(itemId);
 return tx(async c=>{
  const [[item]]=await c.execute('SELECT oi.id,oi.order_id,oi.service_timing,oi.service_status,o.status order_status,o.channel,t.floor FROM order_items oi JOIN orders o ON o.id=oi.order_id LEFT JOIN tables t ON t.id=o.table_id WHERE oi.id=? FOR UPDATE',[itemId]);
  if(register&&register!==item?.floor)fail('WRONG_REGISTER',409);
  if(!item||!tableDeliveryChannel(item.channel))fail('ORDER_CHANNEL_INVALID',409);
  if(['CANCELLED','FINALIZED','DELIVERED'].includes(item.order_status)||item.service_status!=='READY')fail('SERVICE_ITEM_NOT_READY',409);
  await c.execute("UPDATE order_items SET service_status='DELIVERED',service_delivered_at=NOW(),service_delivered_by=? WHERE id=? AND service_status='READY'",[userId,itemId]);
  const [open]=await c.execute("SELECT id FROM order_items WHERE order_id=? AND service_status<>'DELIVERED' FOR UPDATE",[item.order_id]);
  let orderDelivered=false;
  if(open.length===0){await c.execute("UPDATE orders SET status='DELIVERED',delivered_at=COALESCE(delivered_at,NOW()) WHERE id=? AND status NOT IN('CANCELLED','FINALIZED')",[item.order_id]);orderDelivered=true;}
  await audit(c,userId,'SERVICE_ITEM_DELIVERED','ORDER_ITEM',itemId,{orderId:item.order_id,serviceTiming:item.service_timing});
  return{ok:true,orderDelivered};
 });
}

export async function confirmTableDelivery({orderId,userId,register=null}){
 return tx(async c=>{
  const [[o]]=await c.execute('SELECT o.id,o.status,o.channel,t.floor FROM orders o LEFT JOIN tables t ON t.id=o.table_id WHERE o.id=? FOR UPDATE',[orderId]);
  if(register&&register!==o?.floor)fail('WRONG_REGISTER',409);
  if(!o)fail('INVALID_INPUT',404);
  if(!tableDeliveryChannel(o.channel))fail('ORDER_CHANNEL_INVALID',409);
  if(o.status!=='RELEASED')fail('EXPEDITION_REQUIRED',409);
  await c.execute("UPDATE order_items SET service_status='DELIVERED',service_delivered_at=COALESCE(service_delivered_at,NOW()),service_delivered_by=COALESCE(service_delivered_by,?) WHERE order_id=? AND service_status<>'DELIVERED'",[userId,orderId]);
  await c.execute("UPDATE orders SET status='DELIVERED',delivered_at=NOW() WHERE id=?",[orderId]);
  await audit(c,userId,'ORDER_DELIVERED','ORDER',orderId,{});
  return{ok:true};
 });
}

async function audit(c,userId,action,entityType,entityId,data){await c.execute('INSERT INTO audit_log(user_id,action,entity_type,entity_id,data_json,created_at) VALUES(?,?,?,?,?,NOW())',[userId,action,entityType,String(entityId),JSON.stringify(data)]);}
async function assertChannelOpen(c,channel){const [rows]=await c.execute('SELECT day_of_week,open_time,close_time FROM operation_schedule WHERE channel=? AND active=1',[channel]);if(!rows.length)fail('MENU_CLOSED',409);const windows=rows.map(r=>({day:Number(r.day_of_week),open:String(r.open_time).slice(0,5),close:String(r.close_time).slice(0,5)}));if(!isWithinSchedule(new Date(),windows))fail('MENU_CLOSED',409);}
function parse(v){try{return typeof v==='string'?JSON.parse(v):v}catch{return null}}
function orderIdempotencyPolicy(dataKey,previousDataKey=''){return{storeResponse:({trackingToken,...safe})=>safe,restoreResponse:async(safe,c)=>{const [[row]]=await c.execute('SELECT tracking_cipher FROM orders WHERE id=?',[safe.orderId]);if(!row?.tracking_cipher)fail('INTERNAL',500);return {...safe,trackingToken:decryptJson(row.tracking_cipher,dataKey,previousDataKey).token};}};}
