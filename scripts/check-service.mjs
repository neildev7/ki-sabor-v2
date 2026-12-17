import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

// Exercício de integração restrito ao banco de testes do Docker local.
process.env.KS_DEV_PROJECT='kisabor_pdv_1412_test';
process.env.KS_DEV_MYSQL_PORT='3317';
const {ensureOpsEnv: prepararAmbienteLocal,composeArgs: argumentosDoCompose,command: executarComando}=await import('./dev-common.mjs');
const ops=prepararAmbienteLocal();
assert.equal(ops.DEV_MYSQL_PORT,'3317');
assert.equal(ops.DEPLOY_DOMAIN,'pedido.kisabor.test');
const ambiente={...process.env,...ops};
const compose=(...argumentos)=>executarComando('docker',argumentosDoCompose(argumentos),{env: ambiente});
compose('up','-d','mysql');
try {
 const port=executarComando('docker',argumentosDoCompose(['port','mysql','3306']),{env: ambiente,stdio:'pipe'}).stdout.toString().trim();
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
const {pool: conexoes}=await import('../backend/src/db/pool.js');
const {decryptJson: decifrarJson}=await import('../backend/src/core/security.js');
const contato={customerName:'Teste de integração',customerPhone:'+55 (12) 90000-0000',customerCpf:'529.982.247-25'};
const cpfDeTeste='52998224725';
function semCpf(valor){
 const serializado=JSON.stringify(valor);
 assert.ok(!serializado.includes(cpfDeTeste)&&!serializado.includes(contato.customerCpf)&&!serializado.includes('cpf_cipher'));
}
async function conferirIdentificacao(orderId){
 const [[dados]]=await conexoes.execute('SELECT o.customer_name,o.customer_phone,i.cpf_cipher FROM orders o JOIN order_identities i ON o.id=i.order_id WHERE o.id=?',[orderId]);
 assert.equal(dados.customer_name,contato.customerName);
 assert.equal(dados.customer_phone,'12900000000');
 semCpf(dados.cpf_cipher);
 assert.equal(decifrarJson(dados.cpf_cipher,process.env.DATA_ENCRYPTION_KEY).cpf,cpfDeTeste);
}
const servidor=app.listen(0,'127.0.0.1');
await new Promise(ok=>servidor.once('listening',ok));
const base='http://127.0.0.1:'+servidor.address().port+'/api/';
async function solicitar(caminho,corpo,cabecalhos={},esperado){
 const r=await fetch(base+caminho,{method:corpo?'POST':'GET',headers:{'content-type':'application/json',origin:'http://localhost:5173','idempotency-key':randomUUID(),...cabecalhos},body:corpo?JSON.stringify(corpo):undefined});
 const dados=await r.json();
 if(esperado?esperado!==r.status:!r.ok)throw Error([caminho,r.status,dados.error,dados.message].join(' '));
 if(caminho==='auth/login')return {cookie:r.headers.get('set-cookie').split(';')[0],'X-CSRF-Token':dados.csrfToken};
 return dados;
}
const sign=codigo=>solicitar('auth/login',{code: codigo,pin:'123456'});
try{
 const cash=await sign('caixa'),cozinha=await sign('cozinha'),pizza=await sign('pizzaiolo'),waiter=await sign('garcom');
 assert.equal((await solicitar('public/table/access')).manual,false);
 await solicitar('public/table/session/local',{tableNumber:1},{},404);
 const menu=await solicitar('public/menu');
 assert.equal((await solicitar('auth/session',null,cash)).csrfToken,cash['X-CSRF-Token']);
 await solicitar('staff/admin/team',null,waiter,403);
 await solicitar('staff/pdv/cash',null,waiter,403);
 await solicitar('auth/logout',{}, {cookie:waiter.cookie},403);
 await solicitar('auth/session',null,{...cash,'X-KS-Operator':'0/WAITER'},401);
 const temp=await sign('gerente');
 await solicitar('auth/logout',{},temp);
 await solicitar('auth/session',null,temp,401);
 const front={...cash,'X-KS-Register':'FRONT'};
 assert.equal((await solicitar('staff/pdv/tables',null,front)).tables.length,0);
 await solicitar('staff/pdv/cash',null,front);
 console.log('Perfis, posto da frente, CSRF, troca de operador e encerramento de sessão verificados.');
 const item=(nome,momentoDeServir)=>({flavorIds:[menu.products.find(p=>p.name===nome).id],sliceCounts:[Number(menu.sizes[0].slices_count||8)],sizeCode:menu.sizes[0].code,quantity:1,crustId:null,notes:'',serviceTiming: momentoDeServir});
 const postos=['LOWER','UPPER'];
 const accounts=[];
 for(const [i,posto] of postos.entries()){
  const cabecalhos={...cash,'X-KS-Register':posto};
  const pdv=(caminho,corpo,extra={},esperado)=>solicitar('staff/pdv/'+caminho,corpo,{...cabecalhos,...extra},esperado);
  const get=()=>pdv('cash');
  const till=await get();
  const aberturaEmCentavos=10000+i*1000;
  const turno=till.open?till.shift.id:(await pdv('cash/open',{openingCents: aberturaEmCentavos})).shiftId;
  cabecalhos['X-KS-Shift']=String(turno);
  const mesas=(await pdv('tables')).tables;
  assert.equal(mesas.length,i?25:15);
  const numeroMesa=Number(mesas.find(t=>!Number(t.active_orders)).number);
  const rota='tables/'+numeroMesa+'/admission';
  await pdv('tables/'+(i?1:20)+'/admission',{}, {},409);
  const anterior=await pdv(rota,{});
  const ticket=await pdv(rota,{});
  await solicitar('public/table/session',{pass:anterior.target.split('#visita=')[1]},{},409);
  const pass=ticket.target.split('#visita=')[1];
  const [[qr]]=await conexoes.execute('SELECT qr_token_cipher FROM tables WHERE number=?',[numeroMesa]);
  const {token}=decifrarJson(qr.qr_token_cipher,process.env.DATA_ENCRYPTION_KEY);
  const previa=await solicitar('public/table/session',{token});
  assert.ok(!previa.session&&previa.needsPresence);
  await solicitar('public/table/session',{token,code:'000000'},{},409);
  const ss=await solicitar('public/table/session',i?{token,code:ticket.code}:{pass});
  await solicitar('public/table/session',{pass},{},409);
  console.log('QR presencial de uso único validado',posto);
  const guest={'X-Table-Session':ss.session};
  assert.equal((await solicitar('public/table/access',null,guest)).tableNumber,numeroMesa);
  await solicitar('public/call',{reason:'Atendimento na mesa'},guest);
  const chamada=(await pdv('calls')).calls.find(c=>Number(c.table_number)===numeroMesa);
  assert(chamada);
  await pdv('calls/'+chamada.id+'/resolve',{});
  const itens=[item('Calabresa','WITH_PIZZA'),item('Refrigerante lata 350 ml',i?'WITH_PIZZA':'NOW')];
  const tamanho=i?'B':'M';
  const fatias=i?4:6;
  const esperado=i?4400:4900;
  const pizzaItem={...itens[0],sizeCode:tamanho,sliceCounts:[fatias],unitCents:1,discountCents:4400};
  if(!i){
   for(const nome of ['Refrigerante lata 350 ml','Suco de uva','Combo 1','Fritas']){
     await solicitar('public/orders',{items:[{...item(nome,'WITH_PIZZA'),sizeCode:'M',sliceCounts:[6]}]},guest,409);
   }
   await solicitar('public/orders',{items:[{...pizzaItem,sliceCounts:[8]}]},guest,400);
   console.log('Desconto em bebida, porção ou combo e contagem incorreta de fatias bloqueados.');
  }
  itens[0]=pizzaItem;
  const id={'idempotency-key':randomUUID()};
  let dineContactToken;
  if(!i){
   const caminho='public/dine-in/contact';
   const invalido=await solicitar(caminho,{...contato,customerCpf:undefined},{},400);
   assert.equal(invalido.error,'INVALID_CUSTOMER_CPF');
   const preparado=await solicitar(caminho,contato);
   semCpf(preparado);
   dineContactToken=preparado.dineContactToken;
   assert.match(dineContactToken,/^v1[.]/);
   assert.equal((await solicitar('public/table/account',null,guest)).orders.length,0);
   await solicitar('public/orders',{items:itens,dineContactToken},{},404);
   const antigo=await solicitar('public/orders',{items:itens,dineContactToken:'v1.expirado'},guest,409);
   assert.equal(antigo.error,'DINE_CONTACT_EXPIRED');
  }
  const place=()=>i?pdv('assisted',{tableNumber: numeroMesa,items: itens},id):solicitar('public/orders',{items: itens,dineContactToken},{...guest,...id});
  const pedido=await place();
  assert.equal((await place()).orderId,pedido.orderId);
  const {orderId: pedidoId,totalCents: totalEmCentavos}=pedido;
  if(!i){
   await conferirIdentificacao(pedidoId);
   const detalheComContato=await pdv('table/'+numeroMesa);
   assert.equal(detalheComContato.orders[0].customer_phone,'12900000000');
   semCpf(detalheComContato);
  }
  semCpf(pedido);
  assert.equal(Number(totalEmCentavos),esperado);
  const detalhe=()=>pdv('table/'+numeroMesa);
  assert.equal((await detalhe()).orders.length,1);
  const dados=await detalhe();
  assert(!Object.keys(dados.table).some(k=>k.includes('token')));
  await pdv('table/'+(i?1:20),null,{},409);
  assert.ok((await pdv('tables')).tables.every(x=>x.floor===posto));
  const atTable=(await detalhe()).orders[0].items;
  assert.equal(atTable[0].size_code,tamanho);assert.equal(atTable[1].size_code,null);
  const tarefas=async (estacao,h)=>(await solicitar('staff/kds/'+estacao,null,h)).tasks.filter(t=>Number(t.order_id)===Number(pedidoId));
  const make=async(estacao,h)=>{
    const list=await tarefas(estacao,h);
    for(const tarefa of list){
     const url='staff/kds/task/'+tarefa.id+'/';
     if(tarefa.status==='READY')await solicitar(url+'start',{},h);
     await solicitar(url+'complete',{},h);
    }
  };
  assert.equal((await tarefas('BAR',{...cash,'X-KS-Register':postos[1-i]})).length,0);
  assert.equal((await tarefas('BAR',cabecalhos)).length,1);
  const prep=(await tarefas('PIZZAIOLO',pizza))[0];assert.equal(prep.size_code,tamanho);assert.ok(prep.flavors.includes(fatias+' fatias'));
  await make('BAR',cabecalhos);
  const pendente=async()=>(await pdv('deliveries')).items.filter(x=>x.orderId===Number(pedidoId));
  const bebida=(await pendente()).find(x=>x.productName.includes('Refrigerante'));
  assert.equal(bebida.status,i?'WAITING':'READY');
  const deliver=id=>solicitar('staff/pdv/delivery-item/'+id+'/deliver',{},waiter);
  if(!i)await deliver(bebida.id);
  await make('KITCHEN',cozinha);await make('PIZZAIOLO',pizza);
  const revisao=async(h)=>(await solicitar('staff/expedition/orders',null,h)).items.filter(x=>Number(x.id)===Number(pedidoId));
  assert.equal((await revisao({...cash,'X-KS-Register':postos[1-i]})).length,0);
  const grupos=await revisao(cabecalhos);
  assert.ok(grupos.some(x=>x.size_code===tamanho));
  assert.equal(grupos.length,i?2:1);
  for(const x of grupos)await solicitar('staff/expedition/item/'+x.item_id+'/check',{checked:true},cabecalhos);
  await solicitar('staff/expedition/order/'+pedidoId+'/release',{},cabecalhos);
  for(const x of await pendente()){assert.equal(x.status,'READY');await deliver(x.id)}
  assert.equal((await detalhe()).orders[0].status,'DELIVERED');
  const account=()=>solicitar('public/table/account',null,guest);
  assert.equal((await account()).includeService,true);
  const contaPublica=await account();
  assert.ok(!JSON.stringify(contaPublica).includes('12900000000'));
  semCpf(contaPublica);
  const charge=contaPublica.orders[0].items;
  assert.equal(charge[0].sizeCode,tamanho);
  assert.equal(charge[1].sizeCode,null);
  console.log(posto,tamanho,prep.flavors,esperado);
  const toggle=(incluirServico)=>solicitar('public/table/service',{includeService: incluirServico,orderIds:[pedidoId]},guest);
  await toggle(false);assert.equal((await detalhe()).includeService,false);
  await pdv('pay',{orderIds:[pedidoId],includeService:true,parts:[{method:'PIX',amountCents:Math.round(esperado*1.1)}]},{},409);
  await pdv('table/'+numeroMesa+'/service',{includeService:true,orderIds:[pedidoId]});
  assert.equal((await account()).includeService,true);
  if(!i)await toggle(false);
  accounts.push({guest,pdv,get,orderId: pedidoId,totalCents:totalEmCentavos+(i?440:0),openingCents: aberturaEmCentavos,desk: posto,detail: detalhe});
  console.log(posto,numeroMesa,'Chamada, reenvio, preparo, conferência e entrega validados.');
 }
 for(const [i,a] of accounts.entries()){
  const dadosPedido={includeService:Boolean(i),orderIds:[a.orderId],parts:[{method:i?'CASH':'PIX',amountCents:a.totalCents}]};
  await accounts[1-i].pdv('pay',dadosPedido,{},409);
  const id={'idempotency-key':randomUUID()};
  const pago=await a.pdv('pay',dadosPedido,id);
  assert.equal((await a.pdv('pay',dadosPedido,id)).receiptId,pago.receiptId);
  const comprovante='receipts/'+pago.receiptId;
  const {sale: venda,state: estado,connected}=await a.pdv(comprovante);
  assert.equal(estado,'NEW'); assert.equal(connected,false);semCpf(venda);
  assert.ok(venda.items[0].name.includes(i?'Brotinho':'Média'));assert.ok(venda.items[0].sku.endsWith(i?'-B':'-M'));
  assert.equal(venda.items.length,2);assert.equal(venda.total,a.totalCents);
  assert.equal(venda.service,i?440:0);
  assert.equal(venda.payments[0].amount,a.totalCents);
  assert.equal((await a.pdv('receipts')).receipts[0].id,pago.receiptId);
  await accounts[1-i].pdv(comprovante,null,{},409);
  await a.pdv(comprovante+'/fiscal',{action:'issue'},{},409);
  await a.pdv(comprovante+'/file?format=xml',null,{},409);
  console.log('Comprovante validado e emissão fiscal bloqueada no teste.');
  assert.equal((await a.detail()).orders.length,0);
  await solicitar('public/table/account',null,a.guest,404);
  await solicitar('public/table/access',null,a.guest,404);
  await solicitar('public/call',{reason:'Teste de sessão encerrada'},a.guest,404);
  console.log('Acesso encerrado após pagamento em '+a.desk);
  const totals=await a.get();assert.equal(totals.serviceCents,i?440:0);
  console.log('Total',a.totalCents,'service',totals.serviceCents);
  assert.equal(Number(totals.sales[i?'cash_sales':'pix_sales']),a.totalCents);
  assert.equal(Number(totals.expectedCents),a.openingCents+(i?a.totalCents:0));
  console.log(a.desk,'Pagamento correto, sem duplicação e restrito ao posto.');
 }
 for(const [i,a] of accounts.entries()){
  const encerrado=await a.pdv('cash/close',{countedCents:(await a.get()).expectedCents});
  assert.equal(Number(encerrado.differenceCents),0);assert.equal((await a.get()).open,false);
  if(!i)assert.equal((await accounts[1].get()).open,true);
  console.log(a.desk,'Fechamento independente sem diferença.');
 }
 assert.equal(menu.operation.demoDelivery,true);
 const motoboy=await sign('motoboy');
 const posto=(caminho,corpo)=>solicitar('staff/pdv/'+caminho,corpo,front);
 const dispatch=(caminho,corpo)=>solicitar('staff/delivery/'+caminho,corpo,front);
 const turno=await posto('cash');
 front['X-KS-Shift']=String(turno.open?turno.shift.id:(await posto('cash/open',{openingCents:0})).shiftId);
 for(const canal of ['PICKUP','DELIVERY']){
   const entrega=canal==='DELIVERY';
   const dadosPedido={...contato,items:[item('Calabresa','WITH_PIZZA')]};
   const cotacao=entrega?await solicitar('public/delivery/quote',{demoPoint:'MATRIZ'}):null;
   const cabecalhos={'idempotency-key':randomUUID(),...(cotacao?{'X-Delivery-Quote':cotacao.quoteToken}:{})};
   const enviar=()=>solicitar('public/orders/'+canal.toLowerCase(),dadosPedido,cabecalhos);
   if(entrega)assert.equal(cotacao.address.demo,true);
   dadosPedido.expectedTotalCents=4800+(cotacao?.feeCents||0);
   for(const customerCpf of [undefined,'11111111111']){
     const rejeitado=await solicitar('public/orders/'+canal.toLowerCase(),{...dadosPedido,customerCpf},{...cabecalhos,'idempotency-key':randomUUID()},400);
     assert.equal(rejeitado.error,'INVALID_CUSTOMER_CPF');
   }
   await solicitar('public/orders/'+canal.toLowerCase(),{...dadosPedido,expectedTotalCents:1},{...cabecalhos,'idempotency-key':randomUUID()},409);
   const criado=await enviar();
   const {orderId: pedidoId,totalCents: totalEmCentavos,trackingToken: tokenRastreio}=criado;
   assert.equal(totalEmCentavos,dadosPedido.expectedTotalCents);
   assert.equal((await enviar()).orderId,pedidoId);
   await conferirIdentificacao(pedidoId);
   semCpf(criado);
   const track=()=>solicitar('public/track',{trackingToken: tokenRastreio});
   assert.equal((await track()).channel,canal);
   const recebido=(await posto('counter-ready')).incoming.find(o=>o.id===pedidoId);
   assert.equal(recebido.customer_phone,'12900000000');
   semCpf(recebido);
   for(const [estacao,auth] of [['KITCHEN',cozinha],['PIZZAIOLO',pizza],['BAR',front]]){
     const {tasks: tarefas}=await solicitar('staff/kds/'+estacao,null,auth);
     for(const tarefa of tarefas.filter(x=>x.order_id===pedidoId)){
       const caminho='staff/kds/task/'+tarefa.id+'/';
       if(tarefa.status==='READY')await solicitar(caminho+'start',{},auth);
       await solicitar(caminho+'complete',{},auth);
     }
   }
   const revisao=(await solicitar('staff/expedition/orders',null,front)).items.filter(x=>x.id===pedidoId);
   assert.ok(revisao.length);
   for(const x of revisao)await solicitar('staff/expedition/item/'+x.item_id+'/check',{checked:true},front);
   await solicitar('staff/expedition/order/'+pedidoId+'/release',{},front);
   assert.equal((await track()).status,'RELEASED');
   const list=await posto('counter-ready');
   assert.equal(list.orders.some(o=>o.id===pedidoId),!entrega);
   if(!entrega){
     await posto('pay',{orderIds:[pedidoId],includeService:false,parts:[{method:'PIX',amountCents:totalEmCentavos}]});
   }else{
     const rota=(await dispatch('ready')).deliveries.find(d=>d.orderId===pedidoId);
     assert.ok(rota);
     const usuario=(await solicitar('auth/session',null,motoboy)).user;
     const id=rota.deliveryId;
     await dispatch('batch',{courierUserId:usuario.id,deliveryIds:[id]});
     const mine=await solicitar('staff/delivery/mine',null,motoboy);
     assert.ok(mine.deliveries.some(d=>d.id===id&&d.status==='ASSIGNED'));
     await solicitar('staff/delivery/'+id+'/start',{},motoboy);
     assert.equal((await track()).deliveryStatus,'IN_ROUTE');
     await solicitar('staff/delivery/'+id+'/deliver',{method:'PIX',amountCents:totalEmCentavos},motoboy);
     assert.equal((await track()).status,'DELIVERED');
     await dispatch(id+'/settle',{});
   }
   assert.equal((await track()).status,'FINALIZED');
   console.log(entrega?'Delivery, frete, rota, motoboy, entrega e acerto validados.':'Retirada e recebimento no caixa da frente validados.');
 }
 await exerciseWhatsApp({env:app.locals.env,pool: conexoes,menu,desk: posto,item});
 const encerrado=await posto('cash/close',{countedCents:(await posto('cash')).expectedCents});
 assert.equal(Number(encerrado.differenceCents),0);
 console.log('Fechamento da frente sem diferença.');
}finally{servidor.close();await conexoes.end()}


}

async function exerciseWhatsApp({env: ambiente,pool: conexoes,menu,desk: posto,item}){
 const {enqueueWhatsApp: enfileirarMensagemDoWhatsApp,runWhatsAppJob: processarFilaDoWhatsApp}=await import('../backend/src/services/whatsappQueue.js');
 const {respondToWhatsApp: responderNoWhatsApp}=await import('../backend/src/services/whatsappConversation.js');
 const {lookupServiceCep: consultarCepAtendido,quoteDelivery: cotarEntrega}=await import('../backend/src/services/delivery.js');
 const telefone='55129'+String(Date.now()).slice(-8);
 const envWithDelivery={...ambiente,googleRoutesKey:'simulated-test-key'};
 const solicitar=async (url,opcoes)=>{
   if(url.includes('viacep.com.br'))return new Response(JSON.stringify({cep:'12615-000',localidade:'Canas',uf:'SP',logradouro:'',bairro:''}));
   assert.match(JSON.parse(opcoes.body).destination.address,/Canas - SP/);
   return new Response(JSON.stringify({routes:[{distanceMeters:2000,duration:'600s'}]}));
 };
 const deps={
   cepLookup:cep=>consultarCepAtendido(cep,solicitar),
   quoteDelivery:argumentos=>cotarEntrega({...argumentos,env:{...envWithDelivery,demoDelivery:false}},solicitar),
   catalog:async()=>menu,
   interpret:async()=>({intent:'order',items:[item('Calabresa','WITH_PIZZA')]}),
 };
 let respostaAoCliente;
 const hooks={
   respond:mensagem=>responderNoWhatsApp(mensagem,deps),
   send:async (configuracoes,destino,texto)=>{assert.equal(destino,telefone);respostaAoCliente=texto;},
 };
 async function enviar(texto,duplicate=false){
   const evento={id:'wamid.'+randomUUID(),phone: telefone,name:'WhatsApp teste',text: texto,sentAt:Date.now()};
   await enfileirarMensagemDoWhatsApp(duplicate?[evento,evento]:[evento],envWithDelivery);
   assert.equal(await processarFilaDoWhatsApp(envWithDelivery,hooks),true);
   assert.equal(await processarFilaDoWhatsApp(envWithDelivery,hooks),false);
   return respostaAoCliente;
 }
 for(const canal of ['PICKUP','DELIVERY']){
   await enviar(canal==='PICKUP'?'2':'1');
   const localizacao=await enviar(canal==='PICKUP'?'12615-000':'12615-000; 12; Rua das Flores');
   assert.match(localizacao,/Canas/);
   const resumo=await enviar('Uma calabresa grande');
   const [,codigo]=resumo.match(/CONFIRMAR (\d{6})/);
   const contagem=await posto('counter-ready');
   const resultado=await enviar('CONFIRMAR '+codigo,true);
   const [,id]=resultado.match(/Pedido #(\d+)/);
   const pronto=await posto('counter-ready');
   assert.equal(pronto.incoming.length,contagem.incoming.length+1);
   assert.ok(pronto.incoming.some(pedido=>Number(pedido.id)===Number(id)&&pedido.entry_source==='WHATSAPP'&&pedido.channel===canal));
   const [[tarefas]]=await conexoes.execute('SELECT COUNT(*) n FROM kds_tasks WHERE order_id=?',[Number(id)]);
   assert.ok(Number(tarefas.n)>0);
   await posto('order/'+id+'/cancel',{reason:'Encerrar dado fictício do teste'});
 }
 console.log('WhatsApp: retirada e entrega em Canas, mensagem duplicada e pedidos no caixa e KDS verificados.');
}
