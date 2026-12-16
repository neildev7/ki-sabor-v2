import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

// Exercício de integração restrito ao banco de testes do Docker local.
process.env.KS_DEV_PROJECT='kisabor_pdv_1412_test';
process.env.KS_DEV_MYSQL_PORT='3317';
const {ensureOpsEnv,composeArgs,command}=await import('./dev-common.mjs');
const ops=ensureOpsEnv();
assert.equal(ops.DEV_MYSQL_PORT,'3317');
assert.equal(ops.DEPLOY_DOMAIN,'pedido.kisabor.test');
const env={...process.env,...ops};
const compose=(...args)=>command('docker',composeArgs(args),{env});
compose('up','-d','mysql');
try {
 const port=command('docker',composeArgs(['port','mysql','3306']),{env,stdio:'pipe'}).stdout.toString().trim();
 assert.equal(port,'127.0.0.1:3317');
 compose('--profile','admin','run','--rm','db-prepare');
 try {compose('--profile','admin','run','--rm','migrate');}
 finally {compose('run','--rm','--no-deps','db-restrict');}
 compose('--profile','admin','run','--rm','seed');
 Object.assign(process.env,ops,{
   NODE_ENV:'development',APP_ORIGIN:'http://localhost:5173',DEPLOY_DOMAIN:'',
   DB_HOST:'127.0.0.1',DB_PORT:'3317',DB_NAME:'ki_sabor',DB_USER:'ki_sabor_app',
   DB_PASSWORD:ops.MYSQL_APP_PASSWORD,TRUST_PROXY:'0',
   KS_PUBLIC_DEMO:'0',NFCE_MODE:'off',NFCE_FOCUS_TOKEN:'',NFCE_PROFILE_PATH:'',GOOGLE_ROUTES_API_KEY:''
 });
 await exercise();
} finally {
 compose('stop','mysql');
}

async function exercise(){
const {default:app}=await import('../backend/server.js');
const {pool}=await import('../backend/src/db/pool.js');
const server=app.listen(0,'127.0.0.1');
await new Promise(ok=>server.once('listening',ok));
const base='http://127.0.0.1:'+server.address().port+'/api/';
async function request(path,body,headers={},expected){
 const r=await fetch(base+path,{method:body?'POST':'GET',headers:{'content-type':'application/json',origin:'http://localhost:5173','idempotency-key':randomUUID(),...headers},body:body?JSON.stringify(body):undefined});
 const data=await r.json();
 if(expected?expected!==r.status:!r.ok)throw Error([path,r.status,data.error,data.message].join(' '));
 if(path==='auth/login')return {cookie:r.headers.get('set-cookie').split(';')[0],'X-CSRF-Token':data.csrfToken};
 return data;
}
const sign=code=>request('auth/login',{code,pin:'123456'});
try{
 const cash=await sign('caixa'),kitchen=await sign('cozinha'),pizza=await sign('pizzaiolo'),waiter=await sign('garcom');
 assert.equal((await request('public/table/access')).manual,false);
 await request('public/table/session/local',{tableNumber:1},{},404);
 const menu=await request('public/menu');
 assert.equal((await request('auth/session',null,cash)).csrfToken,cash['X-CSRF-Token']);
 await request('staff/admin/team',null,waiter,403);
 await request('staff/pdv/cash',null,waiter,403);
 await request('auth/logout',{}, {cookie:waiter.cookie},403);
 await request('auth/session',null,{...cash,'X-KS-Operator':'0/WAITER'},401);
 const temp=await sign('gerente');
 await request('auth/logout',{},temp);
 await request('auth/session',null,temp,401);
 const front={...cash,'X-KS-Register':'FRONT'};
 assert.equal((await request('staff/pdv/tables',null,front)).tables.length,0);
 await request('staff/pdv/cash',null,front);
 console.log('Perfis, posto da frente, CSRF, troca de operador e encerramento de sessão verificados.');
 const item=(name,serviceTiming)=>({flavorIds:[menu.products.find(p=>p.name===name).id],sliceCounts:[Number(menu.sizes[0].slices_count||8)],sizeCode:menu.sizes[0].code,quantity:1,crustId:null,notes:'',serviceTiming});
 const desks=['LOWER','UPPER'];
 const accounts=[];
 for(const [i,desk] of desks.entries()){
  const headers={...cash,'X-KS-Register':desk};
  const pdv=(path,body,extra={},expected)=>request('staff/pdv/'+path,body,{...headers,...extra},expected);
  const get=()=>pdv('cash');
  const till=await get();
  const openingCents=10000+i*1000;
  const shift=till.open?till.shift.id:(await pdv('cash/open',{openingCents})).shiftId;
  headers['X-KS-Shift']=String(shift);
  const tables=(await pdv('tables')).tables;
  assert.equal(tables.length,i?25:15);
  const tableNumber=Number(tables.find(t=>!Number(t.active_orders)).number);
  const route='tables/'+tableNumber+'/admission';
  await pdv('tables/'+(i?1:20)+'/admission',{}, {},409);
  const previous=await pdv(route,{});
  const ticket=await pdv(route,{});
  await request('public/table/session',{pass:previous.target.split('#visita=')[1]},{},409);
  const pass=ticket.target.split('#visita=')[1];
  const [[qr]]=await pool.execute('SELECT qr_token_cipher FROM tables WHERE number=?',[tableNumber]);
  const {decryptJson}=await import('../backend/src/core/security.js');
  const {token}=decryptJson(qr.qr_token_cipher,process.env.DATA_ENCRYPTION_KEY);
  const preview=await request('public/table/session',{token});
  assert.ok(!preview.session&&preview.needsPresence);
  await request('public/table/session',{token,code:'000000'},{},409);
  const ss=await request('public/table/session',i?{token,code:ticket.code}:{pass});
  await request('public/table/session',{pass},{},409);
  console.log('QR presencial de uso único validado',desk);
  const guest={'X-Table-Session':ss.session};
  assert.equal((await request('public/table/access',null,guest)).tableNumber,tableNumber);
  await request('public/call',{reason:'Atendimento na mesa'},guest);
  const call=(await pdv('calls')).calls.find(c=>Number(c.table_number)===tableNumber);
  assert(call);
  await pdv('calls/'+call.id+'/resolve',{});
  const items=[item('Calabresa','WITH_PIZZA'),item('Refrigerante lata 350 ml',i?'WITH_PIZZA':'NOW')];
  const size=i?'B':'M';
  const slices=i?4:6;
  const expected=i?4400:4900;
  const pizzaItem={...items[0],sizeCode:size,sliceCounts:[slices],unitCents:1,discountCents:4400};
  if(!i){
   for(const name of ['Refrigerante lata 350 ml','Suco de uva','Combo 1','Fritas']){
     await request('public/orders',{items:[{...item(name,'WITH_PIZZA'),sizeCode:'M',sliceCounts:[6]}]},guest,409);
   }
   await request('public/orders',{items:[{...pizzaItem,sliceCounts:[8]}]},guest,400);
   console.log('Desconto em bebida, porção ou combo e contagem incorreta de fatias bloqueados.');
  }
  items[0]=pizzaItem;
  const id={'idempotency-key':randomUUID()};
  const place=()=>i?pdv('assisted',{tableNumber,items},id):request('public/orders',{items},{...guest,...id});
  const order=await place();
  assert.equal((await place()).orderId,order.orderId);
  const {orderId,totalCents}=order;
  assert.equal(Number(totalCents),expected);
  const detail=()=>pdv('table/'+tableNumber);
  assert.equal((await detail()).orders.length,1);
  const data=await detail();
  assert(!Object.keys(data.table).some(k=>k.includes('token')));
  await pdv('table/'+(i?1:20),null,{},409);
  assert.ok((await pdv('tables')).tables.every(x=>x.floor===desk));
  const atTable=(await detail()).orders[0].items;
  assert.equal(atTable[0].size_code,size);assert.equal(atTable[1].size_code,null);
  const tasks=async (station,h)=>(await request('staff/kds/'+station,null,h)).tasks.filter(t=>Number(t.order_id)===Number(orderId));
  const make=async(station,h)=>{
    const list=await tasks(station,h);
    for(const task of list){
     const url='staff/kds/task/'+task.id+'/';
     if(task.status==='READY')await request(url+'start',{},h);
     await request(url+'complete',{},h);
    }
  };
  assert.equal((await tasks('BAR',{...cash,'X-KS-Register':desks[1-i]})).length,0);
  assert.equal((await tasks('BAR',headers)).length,1);
  const prep=(await tasks('PIZZAIOLO',pizza))[0];assert.equal(prep.size_code,size);assert.ok(prep.flavors.includes(slices+' fatias'));
  await make('BAR',headers);
  const pending=async()=>(await pdv('deliveries')).items.filter(x=>x.orderId===Number(orderId));
  const drink=(await pending()).find(x=>x.productName.includes('Refrigerante'));
  assert.equal(drink.status,i?'WAITING':'READY');
  const deliver=id=>request('staff/pdv/delivery-item/'+id+'/deliver',{},waiter);
  if(!i)await deliver(drink.id);
  await make('KITCHEN',kitchen);await make('PIZZAIOLO',pizza);
  const review=async(h)=>(await request('staff/expedition/orders',null,h)).items.filter(x=>Number(x.id)===Number(orderId));
  assert.equal((await review({...cash,'X-KS-Register':desks[1-i]})).length,0);
  const groups=await review(headers);
  assert.ok(groups.some(x=>x.size_code===size));
  assert.equal(groups.length,i?2:1);
  for(const x of groups)await request('staff/expedition/item/'+x.item_id+'/check',{checked:true},headers);
  await request('staff/expedition/order/'+orderId+'/release',{},headers);
  for(const x of await pending()){assert.equal(x.status,'READY');await deliver(x.id)}
  assert.equal((await detail()).orders[0].status,'DELIVERED');
  const account=()=>request('public/table/account',null,guest);
  assert.equal((await account()).includeService,true);
  const charge=(await account()).orders[0].items;
  assert.equal(charge[0].sizeCode,size);
  assert.equal(charge[1].sizeCode,null);
  console.log(desk,size,prep.flavors,expected);
  const toggle=(includeService)=>request('public/table/service',{includeService,orderIds:[orderId]},guest);
  await toggle(false);assert.equal((await detail()).includeService,false);
  await pdv('pay',{orderIds:[orderId],includeService:true,parts:[{method:'PIX',amountCents:Math.round(expected*1.1)}]},{},409);
  await pdv('table/'+tableNumber+'/service',{includeService:true,orderIds:[orderId]});
  assert.equal((await account()).includeService,true);
  if(!i)await toggle(false);
  accounts.push({guest,pdv,get,orderId,totalCents:totalCents+(i?440:0),openingCents,desk,detail});
  console.log(desk,tableNumber,'Chamada, reenvio, preparo, conferência e entrega validados.');
 }
 for(const [i,a] of accounts.entries()){
  const payload={includeService:Boolean(i),orderIds:[a.orderId],parts:[{method:i?'CASH':'PIX',amountCents:a.totalCents}]};
  await accounts[1-i].pdv('pay',payload,{},409);
  const id={'idempotency-key':randomUUID()};
  const paid=await a.pdv('pay',payload,id);
  assert.equal((await a.pdv('pay',payload,id)).receiptId,paid.receiptId);
  const receipt='receipts/'+paid.receiptId;
  const {sale,state,connected}=await a.pdv(receipt);
  assert.equal(state,'NEW'); assert.equal(connected,false);
  assert.ok(sale.items[0].name.includes(i?'Brotinho':'Média'));assert.ok(sale.items[0].sku.endsWith(i?'-B':'-M'));
  assert.equal(sale.items.length,2);assert.equal(sale.total,a.totalCents);
  assert.equal(sale.service,i?440:0);
  assert.equal(sale.payments[0].amount,a.totalCents);
  assert.equal((await a.pdv('receipts')).receipts[0].id,paid.receiptId);
  await accounts[1-i].pdv(receipt,null,{},409);
  await a.pdv(receipt+'/fiscal',{action:'issue'},{},409);
  await a.pdv(receipt+'/file?format=xml',null,{},409);
  console.log('Comprovante validado e emissão fiscal bloqueada no teste.');
  assert.equal((await a.detail()).orders.length,0);
  await request('public/table/account',null,a.guest,404);
  await request('public/table/access',null,a.guest,404);
  await request('public/call',{reason:'Teste de sessão encerrada'},a.guest,404);
  console.log('Acesso encerrado após pagamento em '+a.desk);
  const totals=await a.get();assert.equal(totals.serviceCents,i?440:0);
  console.log('Total',a.totalCents,'service',totals.serviceCents);
  assert.equal(Number(totals.sales[i?'cash_sales':'pix_sales']),a.totalCents);
  assert.equal(Number(totals.expectedCents),a.openingCents+(i?a.totalCents:0));
  console.log(a.desk,'Pagamento correto, sem duplicação e restrito ao posto.');
 }
 for(const [i,a] of accounts.entries()){
  const ended=await a.pdv('cash/close',{countedCents:(await a.get()).expectedCents});
  assert.equal(Number(ended.differenceCents),0);assert.equal((await a.get()).open,false);
  if(!i)assert.equal((await accounts[1].get()).open,true);
  console.log(a.desk,'Fechamento independente sem diferença.');
 }
 assert.equal(menu.operation.demoDelivery,true);
 const courier=await sign('motoboy');
 const desk=(path,body)=>request('staff/pdv/'+path,body,front);
 const dispatch=(path,body)=>request('staff/delivery/'+path,body,front);
 const shift=await desk('cash');
 front['X-KS-Shift']=String(shift.open?shift.shift.id:(await desk('cash/open',{openingCents:0})).shiftId);
 for(const channel of ['PICKUP','DELIVERY']){
   const delivery=channel==='DELIVERY';
   const payload={customerName:'Teste de integração',customerPhone:'12900000000',items:[item('Calabresa','WITH_PIZZA')]};
   const quote=delivery?await request('public/delivery/quote',{demoPoint:'MATRIZ'}):null;
   const headers={'idempotency-key':randomUUID(),...(quote?{'X-Delivery-Quote':quote.quoteToken}:{})};
   const send=()=>request('public/orders/'+channel.toLowerCase(),payload,headers);
   if(delivery)assert.equal(quote.address.demo,true);
   payload.expectedTotalCents=4800+(quote?.feeCents||0);
   await request('public/orders/'+channel.toLowerCase(),{...payload,expectedTotalCents:1},{...headers,'idempotency-key':randomUUID()},409);
   const created=await send();
   const {orderId,totalCents,trackingToken}=created;
   assert.equal(totalCents,payload.expectedTotalCents);
   assert.equal((await send()).orderId,orderId);
   const track=()=>request('public/track',{trackingToken});
   assert.equal((await track()).channel,channel);
   assert.ok((await desk('counter-ready')).incoming.some(o=>o.id===orderId));
   for(const [station,auth] of [['KITCHEN',kitchen],['PIZZAIOLO',pizza],['BAR',front]]){
     const {tasks}=await request('staff/kds/'+station,null,auth);
     for(const task of tasks.filter(x=>x.order_id===orderId)){
       const path='staff/kds/task/'+task.id+'/';
       if(task.status==='READY')await request(path+'start',{},auth);
       await request(path+'complete',{},auth);
     }
   }
   const review=(await request('staff/expedition/orders',null,front)).items.filter(x=>x.id===orderId);
   assert.ok(review.length);
   for(const x of review)await request('staff/expedition/item/'+x.item_id+'/check',{checked:true},front);
   await request('staff/expedition/order/'+orderId+'/release',{},front);
   assert.equal((await track()).status,'RELEASED');
   const list=await desk('counter-ready');
   assert.equal(list.orders.some(o=>o.id===orderId),!delivery);
   if(!delivery){
     await desk('pay',{orderIds:[orderId],includeService:false,parts:[{method:'PIX',amountCents:totalCents}]});
   }else{
     const route=(await dispatch('ready')).deliveries.find(d=>d.orderId===orderId);
     assert.ok(route);
     const user=(await request('auth/session',null,courier)).user;
     const id=route.deliveryId;
     await dispatch('batch',{courierUserId:user.id,deliveryIds:[id]});
     const mine=await request('staff/delivery/mine',null,courier);
     assert.ok(mine.deliveries.some(d=>d.id===id&&d.status==='ASSIGNED'));
     await request('staff/delivery/'+id+'/start',{},courier);
     assert.equal((await track()).deliveryStatus,'IN_ROUTE');
     await request('staff/delivery/'+id+'/deliver',{method:'PIX',amountCents:totalCents},courier);
     assert.equal((await track()).status,'DELIVERED');
     await dispatch(id+'/settle',{});
   }
   assert.equal((await track()).status,'FINALIZED');
   console.log(delivery?'Delivery, frete, rota, motoboy, entrega e acerto validados.':'Retirada e recebimento no caixa da frente validados.');
 }
 await exerciseWhatsApp({env:app.locals.env,pool,menu,desk,item});
 const ended=await desk('cash/close',{countedCents:(await desk('cash')).expectedCents});
 assert.equal(Number(ended.differenceCents),0);
 console.log('Fechamento da frente sem diferença.');
}finally{server.close();await pool.end()}


}

async function exerciseWhatsApp({env,pool,menu,desk,item}){
 const {enqueueWhatsApp,runWhatsAppJob}=await import('../backend/src/services/whatsappQueue.js');
 const {respondToWhatsApp}=await import('../backend/src/services/whatsappConversation.js');
 const {lookupServiceCep,quoteDelivery}=await import('../backend/src/services/delivery.js');
 const phone='55129'+String(Date.now()).slice(-8);
 const envWithDelivery={...env,googleRoutesKey:'simulated-test-key'};
 const request=async (url,options)=>{
   if(url.includes('viacep.com.br'))return new Response(JSON.stringify({cep:'12615-000',localidade:'Canas',uf:'SP',logradouro:'',bairro:''}));
   assert.match(JSON.parse(options.body).destination.address,/Canas - SP/);
   return new Response(JSON.stringify({routes:[{distanceMeters:2000,duration:'600s'}]}));
 };
 const deps={
   cepLookup:cep=>lookupServiceCep(cep,request),
   quoteDelivery:args=>quoteDelivery({...args,env:{...envWithDelivery,demoDelivery:false}},request),
   catalog:async()=>menu,
   interpret:async()=>({intent:'order',items:[item('Calabresa','WITH_PIZZA')]}),
 };
 let reply;
 const hooks={
   respond:message=>respondToWhatsApp(message,deps),
   send:async (settings,to,text)=>{assert.equal(to,phone);reply=text;},
 };
 async function send(text,duplicate=false){
   const event={id:'wamid.'+randomUUID(),phone,name:'WhatsApp teste',text,sentAt:Date.now()};
   await enqueueWhatsApp(duplicate?[event,event]:[event],envWithDelivery);
   assert.equal(await runWhatsAppJob(envWithDelivery,hooks),true);
   assert.equal(await runWhatsAppJob(envWithDelivery,hooks),false);
   return reply;
 }
 for(const channel of ['PICKUP','DELIVERY']){
   await send(channel==='PICKUP'?'2':'1');
   const location=await send(channel==='PICKUP'?'12615-000':'12615-000; 12; Rua das Flores');
   assert.match(location,/Canas/);
   const summary=await send('Uma calabresa grande');
   const [,code]=summary.match(/CONFIRMAR (\d{6})/);
   const count=await desk('counter-ready');
   const result=await send('CONFIRMAR '+code,true);
   const [,id]=result.match(/Pedido #(\d+)/);
   const ready=await desk('counter-ready');
   assert.equal(ready.incoming.length,count.incoming.length+1);
   assert.ok(ready.incoming.some(order=>Number(order.id)===Number(id)&&order.entry_source==='WHATSAPP'&&order.channel===channel));
   const [[tasks]]=await pool.execute('SELECT COUNT(*) n FROM kds_tasks WHERE order_id=?',[Number(id)]);
   assert.ok(Number(tasks.n)>0);
   await desk('order/'+id+'/cancel',{reason:'Encerrar dado fictício do teste'});
 }
 console.log('WhatsApp: retirada e entrega em Canas, mensagem duplicada e pedidos no caixa e KDS verificados.');
}
