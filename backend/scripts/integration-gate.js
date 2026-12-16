import 'dotenv/config';
import { pool } from '../src/db/pool.js';
import { loadEnv } from '../src/config/env.js';
import { decryptJson } from '../src/core/security.js';

const env=loadEnv();
const base=process.env.GATE_BASE_URL||'http://backend:3000';
const origin=process.env.GATE_ORIGIN||env.appOrigin;
const code=process.env.GATE_MANAGER_CODE||process.env.INITIAL_MANAGER_CODE;
const pin=process.env.GATE_MANAGER_PIN||process.env.INITIAL_MANAGER_PIN;
if(!code||!pin)throw new Error('Credenciais do gerente do gate ausentes.');
let cookie='',csrf='';
const idem=label=>`gate-${label}-${crypto.randomUUID()}`;

async function request(path,{method='GET',body,headers={},auth=true,expect=200}={}){
  const h={Accept:'application/json','X-KS-Register':'LOWER',...headers};
  if(!['GET','HEAD'].includes(method))h.Origin=origin;
  if(body!==undefined){h['Content-Type']='application/json';body=JSON.stringify(body)}
  if(auth&&cookie)h.Cookie=cookie;
  if(auth&&csrf&&!['GET','HEAD'].includes(method))h['X-CSRF-Token']=csrf;
  const res=await fetch(base+path,{method,headers:h,body});
  const text=await res.text();let data={};try{data=text?JSON.parse(text):{}}catch{data={text}}
  if(res.status!==expect)throw new Error(`${method} ${path}: esperado ${expect}, recebido ${res.status}: ${text.slice(0,500)}`);
  return{res,data};
}
function assert(cond,msg){if(!cond)throw new Error(msg)}

try{
  const login=await request('/api/auth/login',{method:'POST',auth:false,body:{code,pin}});
  const setCookie=login.res.headers.get('set-cookie')||'';
  assert(setCookie.includes('__Host-ks_session='),'Cookie __Host- ausente');
  for(const flag of ['HttpOnly','Secure','SameSite=Strict','Path=/'])assert(setCookie.includes(flag),`Flag de cookie ausente: ${flag}`);
  cookie=setCookie.split(';')[0];csrf=login.data.csrfToken;assert(csrf,'CSRF ausente no login');

  const duplicateCode=`gate-user-${crypto.randomUUID().slice(0,8)}`;
  await request('/api/staff/admin/team',{method:'POST',body:{code:duplicateCode,name:'Usuário Gate',role:'WAITER',pin:'654321'},expect:201});
  await request('/api/staff/admin/team',{method:'POST',body:{code:duplicateCode,name:'Usuário Gate Duplicado',role:'WAITER',pin:'654321'},expect:409});
  await request('/api/staff/admin/team',{method:'POST',body:{code:`gate-badpin-${crypto.randomUUID().slice(0,8)}`,name:'PIN inválido',role:'WAITER',pin:'123'},expect:400});
  await request(`/api/staff/admin/team/${login.data.user.id}/active`,{method:'POST',body:{active:false},expect:409});

  const baseOperation={tableOrderEnabled:true,pauseQr:false,pauseDelivery:true,pausePickup:false,notice:'',deliveryRadiusKm:8,deliveryBaseCents:500,deliveryPerKmCents:150,quoteMinutes:15,retentionDays:90};
  await request('/api/staff/admin/operation',{method:'PUT',body:baseOperation});
  if(!env.googleRoutesKey)await request('/api/staff/admin/operation',{method:'PUT',body:{...baseOperation,pauseDelivery:false},expect:409});
  const schedule=[];for(const channel of ['QR','PICKUP','DELIVERY'])for(let day=0;day<7;day++){schedule.push({channel,dayOfWeek:day,open:'00:00',close:'23:59'});schedule.push({channel,dayOfWeek:day,open:'23:59',close:'00:01'});}
  await request('/api/staff/admin/schedule',{method:'PUT',body:{schedule}});
  await request('/api/staff/admin/operation',{method:'PUT',body:{...baseOperation,pausePickup:true}});
  await request('/api/staff/pdv/counter-order',{method:'POST',headers:{'Idempotency-Key':idem('pickup-paused')},body:{channel:'PICKUP',items:[]},expect:409});
  await request('/api/staff/admin/operation',{method:'PUT',body:baseOperation});

  const badCsrf=await fetch(base+'/api/staff/admin/operation',{method:'PUT',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json'},body:'{}'});assert(badCsrf.status===403,'Mutações da equipe sem CSRF não foram bloqueadas');
  const badOrigin=await fetch(base+'/api/public/table/session',{method:'POST',headers:{Origin:'https://evil.invalid','Content-Type':'application/json'},body:'{}'});assert(badOrigin.status===403,'Origin público inválido não foi bloqueado');

  const openKey=idem('open');const opened=await request('/api/staff/pdv/cash/open',{method:'POST',headers:{'Idempotency-Key':openKey},body:{openingCents:10000},expect:201});
  const openedRetry=await request('/api/staff/pdv/cash/open',{method:'POST',headers:{'Idempotency-Key':openKey},body:{openingCents:10000},expect:201});
  assert(opened.data.shiftId===openedRetry.data.shiftId,'Abertura do caixa não foi idempotente');

  const [[table]]=await pool.execute(`SELECT qr_token_cipher FROM tables WHERE number=1`);assert(table?.qr_token_cipher,'QR da Mesa 1 ausente');
  const {token}=decryptJson(table.qr_token_cipher,env.dataKey,env.previousDataKey);
  const admission=await request('/api/staff/pdv/tables/1/admission',{method:'POST',body:{}});
  const tableSession=await request('/api/public/table/session',{method:'POST',auth:false,body:{token,code:admission.data.code}});
  const menu=(await request('/api/public/menu',{auth:false})).data;
  const costela=menu.products.find(p=>p.name==='Costela');assert(costela,'Costela ausente');
  const calabresa=menu.products.find(p=>p.name==='Calabresa');assert(calabresa,'Calabresa ausente');
  assert(Number(costela.half_half_enabled)===1&&Number(calabresa.half_half_enabled)===1,'Sabores do gate não estão habilitados para meio a meio');
  assert(costela.kind===calabresa.kind&&costela.station===calabresa.station,'Sabores do gate não são compatíveis para meio a meio');
  const size=menu.sizes.find(s=>s.code==='M')||menu.sizes[0];assert(size,'Tamanho de pizza ausente');
  const orderKey=idem('order');const payload={items:[{flavorIds:[Number(costela.id),Number(calabresa.id)],sizeCode:size.code,quantity:1,notes:'Gate de produção meio a meio'}]};
  const created=await request('/api/public/orders',{method:'POST',auth:false,headers:{'X-Table-Session':tableSession.data.session,'Idempotency-Key':orderKey},body:payload,expect:201});
  const createdRetry=await request('/api/public/orders',{method:'POST',auth:false,headers:{'X-Table-Session':tableSession.data.session,'Idempotency-Key':orderKey},body:payload,expect:201});
  assert(created.data.orderId===createdRetry.data.orderId,'Criação do pedido não foi idempotente');assert(created.data.trackingToken===createdRetry.data.trackingToken,'Retry não reconstruiu o mesmo segredo de acompanhamento cifrado');
  const orderId=Number(created.data.orderId),trackingToken=created.data.trackingToken,total=Number(created.data.totalCents);
  const [[idemRow]]=await pool.execute(`SELECT response_json FROM idempotency_keys WHERE scope='ORDER_CREATE' AND idem_key=?`,[orderKey]);
  assert(idemRow?.response_json&&!String(idemRow.response_json).includes('trackingToken')&&!String(idemRow.response_json).includes(trackingToken),'Idempotência persistiu tracking secret em texto');
  const [[trackingRow]]=await pool.execute(`SELECT tracking_cipher FROM orders WHERE id=?`,[orderId]);assert(String(trackingRow?.tracking_cipher||'').startsWith('v1.')&&!String(trackingRow.tracking_cipher).includes(trackingToken),'Tracking secret não está cifrado no pedido');

  const early=await request(`/api/staff/pdv/order/${orderId}/deliver`,{method:'POST',body:{},expect:409});assert(early.data.error==='EXPEDITION_REQUIRED','Entrega antecipada não foi bloqueada pela Expedição');
  let kitchen=(await request('/api/staff/kds/KITCHEN')).data.tasks.find(t=>Number(t.order_id)===orderId);let pizza=(await request('/api/staff/kds/PIZZAIOLO')).data.tasks.find(t=>Number(t.order_id)===orderId);
  assert(kitchen?.status==='READY','Pré-preparo da Costela não chegou READY na Cozinha');assert(pizza?.status==='WAITING','Pizzaiolo não ficou WAITING pela Costela');
  await request(`/api/staff/kds/task/${kitchen.id}/complete`,{method:'POST',body:{}});
  pizza=(await request('/api/staff/kds/PIZZAIOLO')).data.tasks.find(t=>Number(t.order_id)===orderId);assert(pizza?.status==='READY','Pizzaiolo não foi liberado após pré-preparo');
  await request(`/api/staff/kds/task/${pizza.id}/complete`,{method:'POST',body:{}});
  const expedition=(await request('/api/staff/expedition/orders')).data.items.filter(x=>Number(x.id)===orderId);assert(expedition.length===1,'Pedido não chegou à Expedição');
  for(const item of expedition)await request(`/api/staff/expedition/item/${item.item_id}/check`,{method:'POST',body:{checked:true}});
  await request(`/api/staff/expedition/order/${orderId}/release`,{method:'POST',body:{}});
  await request(`/api/staff/pdv/order/${orderId}/deliver`,{method:'POST',body:{}});

  const cash=Math.min(500,total),card=Math.min(500,total-cash),pix=total-cash-card;const parts=[];if(pix)parts.push({method:'PIX',amountCents:pix});if(cash)parts.push({method:'CASH',amountCents:cash});if(card)parts.push({method:'CARD',amountCents:card});
  const payKey=idem('pay');const paid=await request('/api/staff/pdv/pay',{method:'POST',headers:{'Idempotency-Key':payKey},body:{orderIds:[orderId],parts}});const paidRetry=await request('/api/staff/pdv/pay',{method:'POST',headers:{'Idempotency-Key':payKey},body:{orderIds:[orderId],parts}});assert(paid.data.receiptId===paidRetry.data.receiptId,'Retry financeiro duplicou/alterou recibo');
  const fiscal=(await request('/api/staff/pdv/fiscal')).data.items.filter(x=>Number(x.order_id)===orderId);assert(fiscal.length===1&&fiscal[0].status==='PENDING','Fila fiscal não possui exatamente uma pendência do pedido pago');
  const cashSummary=(await request('/api/staff/pdv/cash')).data;assert(cashSummary.open===true,'Caixa deixou de estar aberto');
  await request('/api/staff/pdv/cash/close',{method:'POST',headers:{'Idempotency-Key':idem('close')},body:{countedCents:Number(cashSummary.expectedCents)}});
  await request('/api/public/ratings',{method:'POST',auth:false,body:{trackingToken,score:5,comment:'Gate integrado'}});

  const op=(await request('/api/staff/admin/operation')).data;await request('/api/staff/admin/operation',{method:'PUT',body:{...op,pauseQr:true}});
  const paused=await request('/api/public/orders',{method:'POST',auth:false,headers:{'X-Table-Session':tableSession.data.session,'Idempotency-Key':idem('paused')},body:payload,expect:409});assert(paused.data.error==='TABLE_QR_PAUSED','Sessão QR já aberta ignorou a pausa global');
  const assistedKey=idem('assisted'),assistedBody={tableNumber:1,items:payload.items};const assisted=await request('/api/staff/pdv/assisted',{method:'POST',headers:{'Idempotency-Key':assistedKey},body:assistedBody,expect:201});const assistedRetry=await request('/api/staff/pdv/assisted',{method:'POST',headers:{'Idempotency-Key':assistedKey},body:assistedBody,expect:201});assert(assisted.data.orderId&&assisted.data.orderId===assistedRetry.data.orderId,'Pedido Assistido não foi idempotente com QR pausado');
  await request(`/api/staff/pdv/order/${assisted.data.orderId}/cancel`,{method:'POST',body:{reason:'Limpeza do gate'}});
  await request('/api/staff/admin/operation',{method:'PUT',body:{...op,pauseQr:false}});

  console.log(JSON.stringify({ok:true,orderId,receiptId:paid.data.receiptId,fiscalId:fiscal[0].id},null,2));
}finally{await pool.end();}
