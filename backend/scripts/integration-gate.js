import 'dotenv/config';
import { pool as conexoes } from '../src/db/pool.js';
import { loadEnv as carregarAmbiente } from '../src/config/env.js';
import { decryptJson as decifrarJson } from '../src/core/security.js';

const ambiente=carregarAmbiente();
const base=process.env.GATE_BASE_URL||'http://backend:3000';
const origem=process.env.GATE_ORIGIN||ambiente.appOrigin;
const codigo=process.env.GATE_MANAGER_CODE||process.env.INITIAL_MANAGER_CODE;
const pin=process.env.GATE_MANAGER_PIN||process.env.INITIAL_MANAGER_PIN;
if(!codigo||!pin)throw new Error('Credenciais do gerente do gate ausentes.');
let cookie='',csrf='';
const idem=rotulo=>`gate-${rotulo}-${crypto.randomUUID()}`;

async function solicitar(caminho,{method: metodo='GET',body: corpo,headers: cabecalhos={},auth=true,expect=200}={}){
  const h={Accept:'application/json','X-KS-Register':'LOWER',...cabecalhos};
  if(!['GET','HEAD'].includes(metodo))h.Origin=origem;
  if(corpo!==undefined){h['Content-Type']='application/json';corpo=JSON.stringify(corpo)}
  if(auth&&cookie)h.Cookie=cookie;
  if(auth&&csrf&&!['GET','HEAD'].includes(metodo))h['X-CSRF-Token']=csrf;
  const resposta=await fetch(base+caminho,{method: metodo,headers:h,body: corpo});
  const texto=await resposta.text();let dados={};try{dados=texto?JSON.parse(texto):{}}catch{dados={text: texto}}
  if(resposta.status!==expect)throw new Error(`${metodo} ${caminho}: esperado ${expect}, recebido ${resposta.status}: ${texto.slice(0,500)}`);
  return {res: resposta,data: dados};
}
function assert(cond,mensagem){if(!cond)throw new Error(mensagem)}

try{
  const login=await solicitar('/api/auth/login',{method:'POST',auth:false,body:{code: codigo,pin}});
  const setCookie=login.res.headers.get('set-cookie')||'';
  assert(setCookie.includes('__Host-ks_session='),'Cookie __Host- ausente');
  for(const flag of ['HttpOnly','Secure','SameSite=Strict','Path=/'])assert(setCookie.includes(flag),`Flag de cookie ausente: ${flag}`);
  cookie=setCookie.split(';')[0];csrf=login.data.csrfToken;assert(csrf,'CSRF ausente no login');

  const duplicateCode=`gate-user-${crypto.randomUUID().slice(0,8)}`;
  await solicitar('/api/staff/admin/team',{method:'POST',body:{code:duplicateCode,name:'Usuário Gate',role:'WAITER',pin:'654321'},expect:201});
  await solicitar('/api/staff/admin/team',{method:'POST',body:{code:duplicateCode,name:'Usuário Gate Duplicado',role:'WAITER',pin:'654321'},expect:409});
  await solicitar('/api/staff/admin/team',{method:'POST',body:{code:`gate-badpin-${crypto.randomUUID().slice(0,8)}`,name:'PIN inválido',role:'WAITER',pin:'123'},expect:400});
  await solicitar(`/api/staff/admin/team/${login.data.user.id}/active`,{method:'POST',body:{active:false},expect:409});

  const baseOperation={tableOrderEnabled:true,pauseQr:false,pauseDelivery:true,pausePickup:false,notice:'',deliveryRadiusKm:8,deliveryBaseCents:500,deliveryPerKmCents:150,quoteMinutes:15,retentionDays:90};
  await solicitar('/api/staff/admin/operation',{method:'PUT',body:baseOperation});
  if(!ambiente.googleRoutesKey)await solicitar('/api/staff/admin/operation',{method:'PUT',body:{...baseOperation,pauseDelivery:false},expect:409});
  const horario=[];for(const canal of ['QR','PICKUP','DELIVERY'])for(let dia=0;dia<7;dia++){horario.push({channel: canal,dayOfWeek:dia,open:'00:00',close:'23:59'});horario.push({channel: canal,dayOfWeek:dia,open:'23:59',close:'00:01'});}
  await solicitar('/api/staff/admin/schedule',{method:'PUT',body:{schedule: horario}});
  await solicitar('/api/staff/admin/operation',{method:'PUT',body:{...baseOperation,pausePickup:true}});
  await solicitar('/api/staff/pdv/counter-order',{method:'POST',headers:{'Idempotency-Key':idem('pickup-paused')},body:{channel:'PICKUP',items:[]},expect:409});
  await solicitar('/api/staff/admin/operation',{method:'PUT',body:baseOperation});

  const badCsrf=await fetch(base+'/api/staff/admin/operation',{method:'PUT',headers:{Origin:origem,Cookie:cookie,'Content-Type':'application/json'},body:'{}'});assert(badCsrf.status===403,'Mutações da equipe sem CSRF não foram bloqueadas');
  const badOrigin=await fetch(base+'/api/public/table/session',{method:'POST',headers:{Origin:'https://evil.invalid','Content-Type':'application/json'},body:'{}'});assert(badOrigin.status===403,'Origin público inválido não foi bloqueado');

  const openKey=idem('open');const aberto=await solicitar('/api/staff/pdv/cash/open',{method:'POST',headers:{'Idempotency-Key':openKey},body:{openingCents:10000},expect:201});
  const openedRetry=await solicitar('/api/staff/pdv/cash/open',{method:'POST',headers:{'Idempotency-Key':openKey},body:{openingCents:10000},expect:201});
  assert(aberto.data.shiftId===openedRetry.data.shiftId,'Abertura do caixa não foi idempotente');

  const [[mesa]]=await conexoes.execute(`SELECT qr_token_cipher FROM tables WHERE number=1`);assert(mesa?.qr_token_cipher,'QR da Mesa 1 ausente');
  const {token}=decifrarJson(mesa.qr_token_cipher,ambiente.dataKey,ambiente.previousDataKey);
  const admission=await solicitar('/api/staff/pdv/tables/1/admission',{method:'POST',body:{}});
  const sessaoMesa=await solicitar('/api/public/table/session',{method:'POST',auth:false,body:{token,code:admission.data.code}});
  const menu=(await solicitar('/api/public/menu',{auth:false})).data;
  const costela=menu.products.find(p=>p.name==='Costela');assert(costela,'Costela ausente');
  const calabresa=menu.products.find(p=>p.name==='Calabresa');assert(calabresa,'Calabresa ausente');
  assert(Number(costela.half_half_enabled)===1&&Number(calabresa.half_half_enabled)===1,'Sabores do gate não estão habilitados para meio a meio');
  assert(costela.kind===calabresa.kind&&costela.station===calabresa.station,'Sabores do gate não são compatíveis para meio a meio');
  const tamanho=menu.sizes.find(s=>s.code==='M')||menu.sizes[0];assert(tamanho,'Tamanho de pizza ausente');
  const orderKey=idem('order');const dadosPedido={items:[{flavorIds:[Number(costela.id),Number(calabresa.id)],sizeCode:tamanho.code,quantity:1,notes:'Gate de produção meio a meio'}]};
  const criado=await solicitar('/api/public/orders',{method:'POST',auth:false,headers:{'X-Table-Session':sessaoMesa.data.session,'Idempotency-Key':orderKey},body:dadosPedido,expect:201});
  const criacaoRepetida=await solicitar('/api/public/orders',{method:'POST',auth:false,headers:{'X-Table-Session':sessaoMesa.data.session,'Idempotency-Key':orderKey},body:dadosPedido,expect:201});
  assert(criado.data.orderId===criacaoRepetida.data.orderId,'Criação do pedido não foi idempotente');assert(criado.data.trackingToken===criacaoRepetida.data.trackingToken,'Retry não reconstruiu o mesmo segredo de acompanhamento cifrado');
  const pedidoId=Number(criado.data.orderId),tokenRastreio=criado.data.trackingToken,total=Number(criado.data.totalCents);
  const [[idemRow]]=await conexoes.execute(`SELECT response_json FROM idempotency_keys WHERE scope='ORDER_CREATE' AND idem_key=?`,[orderKey]);
  assert(idemRow?.response_json&&!String(idemRow.response_json).includes('trackingToken')&&!String(idemRow.response_json).includes(tokenRastreio),'Idempotência persistiu tracking secret em texto');
  const [[trackingRow]]=await conexoes.execute(`SELECT tracking_cipher FROM orders WHERE id=?`,[pedidoId]);assert(String(trackingRow?.tracking_cipher||'').startsWith('v1.')&&!String(trackingRow.tracking_cipher).includes(tokenRastreio),'Tracking secret não está cifrado no pedido');

  const early=await solicitar(`/api/staff/pdv/order/${pedidoId}/deliver`,{method:'POST',body:{},expect:409});assert(early.data.error==='EXPEDITION_REQUIRED','Entrega antecipada não foi bloqueada pela Expedição');
  let cozinha=(await solicitar('/api/staff/kds/KITCHEN')).data.tasks.find(t=>Number(t.order_id)===pedidoId);let pizza=(await solicitar('/api/staff/kds/PIZZAIOLO')).data.tasks.find(t=>Number(t.order_id)===pedidoId);
  assert(cozinha?.status==='READY','Pré-preparo da Costela não chegou READY na Cozinha');assert(pizza?.status==='WAITING','Pizzaiolo não ficou WAITING pela Costela');
  await solicitar(`/api/staff/kds/task/${cozinha.id}/complete`,{method:'POST',body:{}});
  pizza=(await solicitar('/api/staff/kds/PIZZAIOLO')).data.tasks.find(t=>Number(t.order_id)===pedidoId);assert(pizza?.status==='READY','Pizzaiolo não foi liberado após pré-preparo');
  await solicitar(`/api/staff/kds/task/${pizza.id}/complete`,{method:'POST',body:{}});
  const expedition=(await solicitar('/api/staff/expedition/orders')).data.items.filter(x=>Number(x.id)===pedidoId);assert(expedition.length===1,'Pedido não chegou à Expedição');
  for(const item of expedition)await solicitar(`/api/staff/expedition/item/${item.item_id}/check`,{method:'POST',body:{checked:true}});
  await solicitar(`/api/staff/expedition/order/${pedidoId}/release`,{method:'POST',body:{}});
  await solicitar(`/api/staff/pdv/order/${pedidoId}/deliver`,{method:'POST',body:{}});

  const cash=Math.min(500,total),card=Math.min(500,total-cash),pix=total-cash-card;const partes=[];if(pix)partes.push({method:'PIX',amountCents:pix});if(cash)partes.push({method:'CASH',amountCents:cash});if(card)partes.push({method:'CARD',amountCents:card});
  const payKey=idem('pay');const pago=await solicitar('/api/staff/pdv/pay',{method:'POST',headers:{'Idempotency-Key':payKey},body:{orderIds:[pedidoId],parts: partes}});const pagamentoRepetido=await solicitar('/api/staff/pdv/pay',{method:'POST',headers:{'Idempotency-Key':payKey},body:{orderIds:[pedidoId],parts: partes}});assert(pago.data.receiptId===pagamentoRepetido.data.receiptId,'Retry financeiro duplicou/alterou recibo');
  const fiscal=(await solicitar('/api/staff/pdv/fiscal')).data.items.filter(x=>Number(x.order_id)===pedidoId);assert(fiscal.length===1&&fiscal[0].status==='PENDING','Fila fiscal não possui exatamente uma pendência do pedido pago');
  const cashSummary=(await solicitar('/api/staff/pdv/cash')).data;assert(cashSummary.open===true,'Caixa deixou de estar aberto');
  await solicitar('/api/staff/pdv/cash/close',{method:'POST',headers:{'Idempotency-Key':idem('close')},body:{countedCents:Number(cashSummary.expectedCents)}});
  await solicitar('/api/public/ratings',{method:'POST',auth:false,body:{trackingToken: tokenRastreio,score:5,comment:'Gate integrado'}});

  const encerrada=await solicitar('/api/public/orders',{method:'POST',auth:false,headers:{'X-Table-Session':sessaoMesa.data.session,'Idempotency-Key':idem('visita-encerrada')},body:dadosPedido,expect:404});
  assert(encerrada.data.error==='TABLE_NOT_FOUND','O pagamento da última comanda não encerrou a visita');
  const novaLiberacao=await solicitar('/api/staff/pdv/tables/1/admission',{method:'POST',body:{}});
  const novaVisita=await solicitar('/api/public/table/session',{method:'POST',auth:false,body:{token,code:novaLiberacao.data.code}});
  assert(novaVisita.data.session,'A nova visita precisa de sessão antes do teste de pausa');
  const operacao=(await solicitar('/api/staff/admin/operation')).data;
  await solicitar('/api/staff/admin/operation',{method:'PUT',body:{...operacao,pauseQr:true}});
  const pausado=await solicitar('/api/public/orders',{method:'POST',auth:false,headers:{'X-Table-Session':novaVisita.data.session,'Idempotency-Key':idem('pausa-qr')},body:dadosPedido,expect:409});
  assert(pausado.data.error==='TABLE_QR_PAUSED','A nova visita ignorou a pausa global do QR');
  const assistedKey=idem('assisted'),assistedBody={tableNumber:1,items:dadosPedido.items};const assisted=await solicitar('/api/staff/pdv/assisted',{method:'POST',headers:{'Idempotency-Key':assistedKey},body:assistedBody,expect:201});const assistedRetry=await solicitar('/api/staff/pdv/assisted',{method:'POST',headers:{'Idempotency-Key':assistedKey},body:assistedBody,expect:201});assert(assisted.data.orderId&&assisted.data.orderId===assistedRetry.data.orderId,'Pedido Assistido não foi idempotente com QR pausado');
  await solicitar(`/api/staff/pdv/order/${assisted.data.orderId}/cancel`,{method:'POST',body:{reason:'Limpeza do gate'}});
  await solicitar('/api/staff/admin/operation',{method:'PUT',body:{...operacao,pauseQr:false}});

  console.log(JSON.stringify({ok:true,orderId: pedidoId,receiptId:pago.data.receiptId,fiscalId:fiscal[0].id},null,2));
}finally{await conexoes.end();}
