import { tx as transacao } from '../db/pool.js';
import { fail as falhar } from '../core/errors.js';
import { randomToken as gerarTokenAleatorio,sha256,encryptJson as cifrarJson,decryptJson as decifrarJson } from '../core/security.js';
import { withIdempotency as comIdempotencia } from '../core/idempotency.js';
import { computePizzaPrice as calcularPrecoDaPizza,computeOrderTotal as calcularTotalDoPedido } from '../core/pricing.js';
import { isWithinSchedule as estaNoHorario } from '../core/schedule.js';
import { productionPlan as planejarProducao } from '../core/production.js';
import { assertHalfHalfEnabled as validarDivisaoDeSabores } from '../core/halfHalf.js';
import { normalizeOrderItemInput as normalizarItemDoPedido } from '../core/orderInput.js';
import { asObject as comoObjeto,positiveInteger as inteiroPositivo } from '../core/input.js';
import { verifyDeliveryQuoteToken,tableDeliveryChannel } from '../core/deliveryQuote.js';
import {validarIdentificacaoDoPedido,protegerCpfNaIdempotencia,lerIdentificacaoParaMesa} from '../core/identificacaoPedido.js';
import {memberForOrder} from './tableMembers.js';
import {planOrderStock} from './ingredientStock.js';

async function criarPedidoDaMesa(
 {tableSession: sessaoMesa,payload: dadosPedido,idempotencyKey: chaveIdempotencia,dataKey: chaveDosDados,previousDataKey: chaveAnteriorDosDados=''}
) {
 dadosPedido=comoObjeto(dadosPedido);
 return transacao(async c=>comIdempotencia(c,{scope:'ORDER_CREATE',key:chaveIdempotencia,payload:{tableSessionHash:sha256(String(sessaoMesa||'')),items:dadosPedido.items,dineContactToken:dadosPedido.dineContactToken,tableMemberName:dadosPedido.tableMemberName,tableMemberId:dadosPedido.tableMemberId},...orderIdempotencyPolicy(chaveDosDados,chaveAnteriorDosDados)},async()=>{
  const [[mesa]]=await c.execute("SELECT t.id,t.number,t.active,s.expires_at FROM table_sessions s JOIN tables t ON t.id=s.table_id WHERE s.token_hash=? FOR UPDATE",[sha256(sessaoMesa)]);
  if(!mesa||!mesa.active||new Date(mesa.expires_at)<=new Date())falhar('TABLE_NOT_FOUND',404);
  const [[pause]]=await c.execute("SELECT value_json FROM settings WHERE setting_key='operation'");
  const operacao=parse(pause?.value_json)||{};
  if(operacao.pauseQr)falhar('TABLE_QR_PAUSED',409);
  if(operacao.tableOrderEnabled!==true)falhar('TABLE_ORDER_DISABLED',409);
  await assertChannelOpen(c,'QR');
  const identificacao=dadosPedido.dineContactToken===undefined?null:lerIdentificacaoParaMesa(dadosPedido.dineContactToken,chaveDosDados,chaveAnteriorDosDados);
  const membro=dadosPedido.tableMemberId!=null?await memberForOrder(c,mesa.id,dadosPedido.tableMemberId):null;
  const nomePessoa=membro?.name||(typeof dadosPedido.tableMemberName==='string'?dadosPedido.tableMemberName.trim():'');
  if(nomePessoa.length<2||nomePessoa.length>60||!/[^\s]/u.test(nomePessoa)||/[\p{Cc}]/u.test(nomePessoa))falhar('INVALID_INPUT',400);
  const itensCalculados=await calcularItens(c,dadosPedido.items),total=calcularTotalDoPedido(itensCalculados.items);
  if(dadosPedido.expectedTotalCents!=null&&dadosPedido.expectedTotalCents!==total)falhar('PRICE_CHANGED',409);
  const rastreio=gerarTokenAleatorio(32),hashRastreio=sha256(rastreio),rastreioCifrado=cifrarJson({token:rastreio},chaveDosDados);
  const [r]=await c.execute("INSERT INTO orders(channel,table_id,status,total_cents,customer_name,customer_phone,tracking_hash,tracking_cipher,created_at) VALUES('TABLE',?,'CONFIRMED',?,?,?,?,?,NOW())",[mesa.id,total,nomePessoa,identificacao?.telefone??null,hashRastreio,rastreioCifrado]);
  if(membro)await c.execute('UPDATE orders SET table_member_id=? WHERE id=?',[membro.id,r.insertId]);
  await guardarCpf(c,r.insertId,identificacao,chaveDosDados);
  await persistItems(c,r.insertId,itensCalculados.items);
  await registrarAuditoria(c,null,'ORDER_CREATED','ORDER',r.insertId,{channel:'TABLE',tableNumber:mesa.number,total});
  return {orderId:r.insertId,trackingToken:rastreio,totalCents:total};
 }));
}

export { criarPedidoDaMesa as createTableOrder };

async function calcularItens(c, itens) {
 if(!Array.isArray(itens)||!itens.length||itens.length>30)falhar('INVALID_INPUT',400);
 const saida=[];
 for(const fonte of itens){
  const {ids,sizeCode: codigoTamanho,quantity: quantidade,notes: observacoes,crustId: bordaId,sliceCounts: quantidadesDeFatias,serviceTiming: momentoDeServir}=normalizarItemDoPedido(fonte);
  const [found]=await c.query('SELECT id,name,price_cents,kind,half_half_enabled,station,requires_prep,available FROM products WHERE id IN ('+ids.map(()=>'?').join(',')+')',ids);
  if(found.length!==ids.length||found.some(x=>!x.available))falhar('PRODUCT_UNAVAILABLE',409);
  const byId=new Map(found.map(f=>[Number(f.id),f])),linhas=ids.map(id=>byId.get(id));
  if(momentoDeServir==='NOW'&&linhas.some(linha=>linha.station!=='CASHIER'))falhar('INVALID_INPUT',400);
  validarDivisaoDeSabores(linhas);
  const pizza=linhas.every(linha=>linha.station==='PIZZAIOLO');
  if(!pizza && (codigoTamanho!=='G'||linhas.length!==1))falhar('SIZE_UNAVAILABLE',409);
  const [[configuredSize]]=await c.execute('SELECT slices_count,discount_cents FROM global_sizes WHERE code=? AND active=1',[codigoTamanho]);
  if(!configuredSize)falhar('SIZE_UNAVAILABLE',409);
  const totalSlices=Number(configuredSize.slices_count);
  if(!Number.isInteger(totalSlices)||totalSlices<1||totalSlices>32)falhar('INVALID_INPUT',409);
  const portions=quantidadesDeFatias||(ids.length===1?[totalSlices]:[Math.ceil(totalSlices/2),Math.floor(totalSlices/2)]);
  if(portions.length!==ids.length||portions.some(n=>!Number.isInteger(n)||n<1)||portions.reduce((a,b)=>a+b,0)!==totalSlices)falhar('INVALID_INPUT',400);
  const tamanhos={};
  for(const f of linhas){
   const [s]=await c.execute('SELECT gs.code size_code,COALESCE(ps.extra_cents,gs.extra_cents) extra_cents,(gs.active=1 AND COALESCE(ps.available,1)=1) available FROM global_sizes gs LEFT JOIN product_sizes ps ON ps.product_id=? AND ps.size_code=gs.code WHERE gs.code=?',[f.id,codigoTamanho]);
   tamanhos[String(f.id)]={[codigoTamanho]:s[0]?{extraCents:s[0].extra_cents,available:!!s[0].available}:null};
  }
  let borda=null;
  if(bordaId!==null){
   if(linhas.some(linha=>linha.station!=='PIZZAIOLO'))falhar('INVALID_INPUT',400);
   const [[linha]]=await c.execute('SELECT id,name,price_cents,active FROM crust_options WHERE id=?',[bordaId]);
   if(!linha||!linha.active)falhar('PRODUCT_UNAVAILABLE',409);
   borda={id:Number(linha.id),name:linha.name,priceCents:Number(linha.price_cents)};
  }
  const priced=calcularPrecoDaPizza({flavors:linhas.map(f=>({id:f.id,basePriceCents:f.price_cents,kind:f.kind})),sizeCode: codigoTamanho,sizesByFlavor:tamanhos,quantity: quantidade,discountCents:pizza?Number(configuredSize.discount_cents):0,crustCents:borda?.priceCents||0});
  saida.push({quantity: quantidade,sizeCode: codigoTamanho,unitCents:priced.unitCents,totalCents:priced.totalCents,notes: observacoes,crust: borda,serviceTiming: momentoDeServir,flavors:linhas.map((f,i)=>({...f,position:i+1,sliceCount:portions[i]}))});
 }
 return {items:saida};
}

export { calcularItens as buildItems };

async function criarPedidoParaRetirada(
 {payload: dadosPedido,idempotencyKey: chaveIdempotencia,dataKey: chaveDosDados,previousDataKey: chaveAnteriorDosDados='',contactSecret,entrySource=null}
) {
 dadosPedido=comoObjeto(dadosPedido);
 return transacao(async c=>comIdempotencia(c,{scope:'PICKUP_ORDER_CREATE',key:chaveIdempotencia,payload:protegerCpfNaIdempotencia(dadosPedido,contactSecret),...orderIdempotencyPolicy(chaveDosDados,chaveAnteriorDosDados)},async()=>{
  const [[configuracao]]=await c.execute("SELECT value_json FROM settings WHERE setting_key='operation'");
  const operacao=parse(configuracao?.value_json)||{};
  if(operacao.pausePickup!==false)falhar('MENU_CLOSED',409);
  await assertChannelOpen(c,'PICKUP');
  const identificacao=identificarPedidoExterno(dadosPedido,entrySource);
  const itensCalculados=await calcularItens(c,dadosPedido.items),total=calcularTotalDoPedido(itensCalculados.items);
  if(dadosPedido.expectedTotalCents!=null&&dadosPedido.expectedTotalCents!==total)falhar('PRICE_CHANGED',409);
  const rastreio=gerarTokenAleatorio(32),hashRastreio=sha256(rastreio),rastreioCifrado=cifrarJson({token:rastreio},chaveDosDados);
  const [r]=await c.execute("INSERT INTO orders(channel,entry_source,status,total_cents,customer_name,customer_phone,tracking_hash,tracking_cipher,created_at) VALUES('PICKUP',?,'CONFIRMED',?,?,?,?,?,NOW())",[entrySource,total,identificacao.nome,identificacao.telefone,hashRastreio,rastreioCifrado]);
  await guardarCpf(c,r.insertId,identificacao,chaveDosDados);
  await persistItems(c,r.insertId,itensCalculados.items);
  await registrarAuditoria(c,null,'PICKUP_ORDER_CREATED','ORDER',r.insertId,{total});
  return {orderId:r.insertId,trackingToken:rastreio,totalCents:total};
 }));
}

export { criarPedidoParaRetirada as createPickupOrder };

async function criarPedidoAssistido(
 {register: caixa=null,tableNumber: numeroMesa,payload: dadosPedido,userId: usuarioId,idempotencyKey: chaveIdempotencia,dataKey: chaveDosDados,previousDataKey: chaveAnteriorDosDados=''}
) {
 dadosPedido=comoObjeto(dadosPedido);numeroMesa=inteiroPositivo(numeroMesa);
 return transacao(async c=>comIdempotencia(c,{scope:'ASSISTED_ORDER_CREATE',key:chaveIdempotencia,payload:{tableNumber: numeroMesa,items:dadosPedido.items},userId: usuarioId,...orderIdempotencyPolicy(chaveDosDados,chaveAnteriorDosDados)},async()=>{
  const [[mesa]]=await c.execute('SELECT id,number,active,floor FROM tables WHERE number=? FOR UPDATE',[numeroMesa]);
  if(!mesa||!mesa.active)falhar('TABLE_NOT_FOUND',404);
  if(caixa&&caixa!==mesa.floor)falhar('WRONG_REGISTER',409);
  const itensCalculados=await calcularItens(c,dadosPedido.items),total=calcularTotalDoPedido(itensCalculados.items);
  if(dadosPedido.expectedTotalCents!=null&&dadosPedido.expectedTotalCents!==total)falhar('PRICE_CHANGED',409);
  const rastreio=gerarTokenAleatorio(32),hashRastreio=sha256(rastreio),rastreioCifrado=cifrarJson({token:rastreio},chaveDosDados);
  const [r]=await c.execute("INSERT INTO orders(channel,table_id,status,total_cents,tracking_hash,tracking_cipher,created_at) VALUES('ASSISTED',?,'CONFIRMED',?,?,?,NOW())",[mesa.id,total,hashRastreio,rastreioCifrado]);
  await persistItems(c,r.insertId,itensCalculados.items);
  await registrarAuditoria(c,usuarioId,'ASSISTED_ORDER_CREATED','ORDER',r.insertId,{tableNumber:mesa.number,total});
  return {orderId:r.insertId,totalCents:total,trackingToken:rastreio};
 }));
}

export { criarPedidoAssistido as createAssistedOrder };

async function criarPedidoParaEntrega(
 {quoteToken: tokenCotacao,payload: dadosPedido,idempotencyKey: chaveIdempotencia,dataKey: chaveDosDados,previousDataKey: chaveAnteriorDosDados='',quoteSecret,entrySource=null}
) {
 dadosPedido=comoObjeto(dadosPedido);
 const {quoteId: cotacaoId}=verifyDeliveryQuoteToken(tokenCotacao,quoteSecret);
 return transacao(async c=>comIdempotencia(c,{scope:'DELIVERY_ORDER_CREATE',key:chaveIdempotencia,payload:{quoteId: cotacaoId,...protegerCpfNaIdempotencia(dadosPedido,quoteSecret)},...orderIdempotencyPolicy(chaveDosDados,chaveAnteriorDosDados)},async()=>{
  const [[configuracao]]=await c.execute("SELECT value_json FROM settings WHERE setting_key='operation' FOR UPDATE");
  const operacao=parse(configuracao?.value_json)||{};
  if(operacao.pauseDelivery!==false)falhar('MENU_CLOSED',409);
  await assertChannelOpen(c,'DELIVERY');
  const [[q]]=await c.execute('SELECT * FROM delivery_quotes WHERE id=? AND quote_hash=? FOR UPDATE',[cotacaoId,sha256(tokenCotacao)]);
  if(!q||q.used_at||new Date(q.expires_at)<=new Date())falhar(q?.used_at?'QUOTE_USED':'INVALID_QUOTE',409);
  const identificacao=identificarPedidoExterno(dadosPedido,entrySource);
  const itensCalculados=await calcularItens(c,dadosPedido.items),total=calcularTotalDoPedido(itensCalculados.items,Number(q.fee_cents));
  if(dadosPedido.expectedTotalCents!=null&&dadosPedido.expectedTotalCents!==total)falhar('PRICE_CHANGED',409);
  const rastreio=gerarTokenAleatorio(32),hashRastreio=sha256(rastreio),rastreioCifrado=cifrarJson({token:rastreio},chaveDosDados);
  const [r]=await c.execute("INSERT INTO orders(channel,entry_source,status,total_cents,customer_name,customer_phone,address_cipher,tracking_hash,tracking_cipher,created_at) VALUES('DELIVERY',?,'CONFIRMED',?,?,?,?,?,?,NOW())",[entrySource,total,identificacao.nome,identificacao.telefone,q.address_cipher,hashRastreio,rastreioCifrado]);
  await guardarCpf(c,r.insertId,identificacao,chaveDosDados);
  await persistItems(c,r.insertId,itensCalculados.items);
  await c.execute('UPDATE delivery_quotes SET used_at=NOW(),address_cipher=NULL WHERE id=?',[q.id]);
  await registrarAuditoria(c,null,'DELIVERY_ORDER_CREATED','ORDER',r.insertId,{total,distanceMeters:q.distance_meters,feeCents:q.fee_cents});
  return {orderId:r.insertId,trackingToken:rastreio,totalCents:total};
 }));
}

export { criarPedidoParaEntrega as createDeliveryOrder };

function identificarPedidoExterno(dados,origem){
 if(origem!=='WHATSAPP')return validarIdentificacaoDoPedido(dados);
 const nome=String(dados.customerName||'').trim().slice(0,120);
 const telefone=String(dados.customerPhone||'').replace(/\D/g,'');
 if(!nome||!/^\d{10,13}$/.test(telefone))falhar('INVALID_INPUT',400);
 return {nome,telefone};
}

async function guardarCpf(c,pedidoId,identificacao,chave){
 if(!identificacao?.cpf)return;
 await c.execute('INSERT INTO order_identities(order_id,cpf_cipher) VALUES(?,?)',
  [pedidoId,cifrarJson({cpf:identificacao.cpf},chave)]);
}


async function criarPedidoDeBalcao(
 {channel: canal,payload: dadosPedido,userId: usuarioId,dataKey: chaveDosDados,previousDataKey: chaveAnteriorDosDados='',idempotencyKey: chaveIdempotencia}
) {
 dadosPedido=comoObjeto(dadosPedido);
 const normalized=['COUNTER','PHONE','PICKUP'].includes(canal)?canal:null;
 if(!normalized)falhar('INVALID_INPUT',400);
 return transacao(async c=>comIdempotencia(c,{scope:'COUNTER_ORDER_CREATE',key:chaveIdempotencia,payload:{channel:normalized,customerName:dadosPedido.customerName,customerPhone:dadosPedido.customerPhone,items:dadosPedido.items},userId: usuarioId,...orderIdempotencyPolicy(chaveDosDados,chaveAnteriorDosDados)},async()=>{
  if(normalized==='PICKUP'){
   const [[configuracao]]=await c.execute("SELECT value_json FROM settings WHERE setting_key='operation' FOR UPDATE");
   const operacao=parse(configuracao?.value_json)||{};
   if(operacao.pausePickup)falhar('MENU_CLOSED',409);
   await assertChannelOpen(c,'PICKUP');
  }
  const telefone=String(dadosPedido.customerPhone||'').replace(/\D/g,''),nome=String(dadosPedido.customerName||'').trim().slice(0,120);
  if(normalized==='PHONE'&&(!nome||telefone.length<10||telefone.length>13))falhar('INVALID_INPUT',400);
  const itensCalculados=await calcularItens(c,dadosPedido.items),total=calcularTotalDoPedido(itensCalculados.items);
  if(dadosPedido.expectedTotalCents!=null&&dadosPedido.expectedTotalCents!==total)falhar('PRICE_CHANGED',409);
  const rastreio=gerarTokenAleatorio(32),hashRastreio=sha256(rastreio),rastreioCifrado=cifrarJson({token:rastreio},chaveDosDados);
  const [r]=await c.execute("INSERT INTO orders(channel,status,total_cents,customer_name,customer_phone,tracking_hash,tracking_cipher,created_at) VALUES(?,'CONFIRMED',?,?,?,?,?,NOW())",[normalized,total,nome||null,telefone||null,hashRastreio,rastreioCifrado]);
  await persistItems(c,r.insertId,itensCalculados.items);
  await registrarAuditoria(c,usuarioId,'COUNTER_ORDER_CREATED','ORDER',r.insertId,{channel:normalized,total});
  return {orderId:r.insertId,totalCents:total,trackingToken:rastreio};
 }));
}

export { criarPedidoDeBalcao as createCounterOrder };

async function persistItems(c,pedidoId,itens){
 const [[pedido]]=await c.execute('SELECT channel FROM orders WHERE id=?',[pedidoId]);
 for(const item of itens){
  const bebidaNaMesa=['TABLE','ASSISTED'].includes(pedido.channel)&&item.flavors.every(f=>f.station==='CASHIER');
  const [ir]=await c.execute("INSERT INTO order_items(order_id,quantity,size_code,crust_option_id,unit_cents,crust_cents,total_cents,notes,service_timing,service_status,service_ready_at) VALUES(?,?,?,?,?,?,?,?,?,?,IF(?,NOW(),NULL))",[pedidoId,item.quantity,item.sizeCode,item.crust?.id||null,item.unitCents,item.crust?.priceCents||0,item.totalCents,item.notes||null,bebidaNaMesa?'NOW':item.serviceTiming,bebidaNaMesa?'READY':'WAITING',bebidaNaMesa]);
  for(const f of item.flavors)await c.execute('INSERT INTO order_item_flavors(order_item_id,product_id,position,slice_count) VALUES(?,?,?,?)',[ir.insertId,f.id,f.position,f.sliceCount]);
  if(!bebidaNaMesa)await createTasks(c,pedidoId,ir.insertId,item);
 }
 await planOrderStock(c,pedidoId);
}

async function createTasks(c,pedidoId,itemId,item){
 const {makeStation,needsPrep}=planejarProducao(item.flavors);let prepId=null;
 if(needsPrep){const [p]=await c.execute("INSERT INTO kds_tasks(order_id,order_item_id,station,status,task_type,priority,created_at) VALUES(?,?,'KITCHEN','READY','PREP',0,NOW())",[pedidoId,itemId]);prepId=p.insertId;}
 await c.execute("INSERT INTO kds_tasks(order_id,order_item_id,station,status,task_type,depends_on_task_id,priority,created_at) VALUES(?,?,?,?,'MAKE',?,0,NOW())",[pedidoId,itemId,makeStation,needsPrep?'WAITING':'READY',prepId]);
}

async function concluirTarefa({taskId: tarefaId,userId: usuarioId}) {
 return transacao(async c=>{
  const [[indicio]]=await c.execute('SELECT order_id FROM kds_tasks WHERE id=?',[tarefaId]);if(!indicio)falhar('INVALID_INPUT',404);
  await c.execute('SELECT id FROM orders WHERE id=? FOR UPDATE',[indicio.order_id]);
  const [[t]]=await c.execute('SELECT * FROM kds_tasks WHERE id=? FOR UPDATE',[tarefaId]);
  if(!t)falhar('INVALID_INPUT',404);
  if(t.status==='WAITING')falhar('KDS_DEPENDENCY',409);
  if(!['READY','IN_PROGRESS'].includes(t.status))falhar('INVALID_INPUT',409);
  await c.execute("UPDATE kds_tasks SET status='DONE',completed_at=NOW(),completed_by=? WHERE id=?",[usuarioId,tarefaId]);
  await c.execute("UPDATE kds_tasks SET status='READY' WHERE depends_on_task_id=? AND status='WAITING'",[tarefaId]);
  await markReadyNowItem(c,t.order_item_id);
  const [left]=await c.execute("SELECT id FROM kds_tasks WHERE order_id=? AND status<>'DONE' FOR UPDATE",[t.order_id]);
  if(left.length===0){
   const [undelivered]=await c.execute("SELECT id FROM order_items WHERE order_id=? AND service_status<>'DELIVERED' FOR UPDATE",[t.order_id]);
   if(undelivered.length===0)await c.execute("UPDATE orders SET status='DELIVERED',delivered_at=COALESCE(delivered_at,NOW()) WHERE id=? AND status NOT IN('CANCELLED','FINALIZED')",[t.order_id]);
   else await c.execute("UPDATE orders SET status='EXPEDITION' WHERE id=? AND status NOT IN('CANCELLED','FINALIZED')",[t.order_id]);
  }
  await registrarAuditoria(c,usuarioId,'KDS_TASK_DONE','KDS_TASK',tarefaId,{});
  return{ok:true};
 });
}

export { concluirTarefa as completeTask };

async function markReadyNowItem(c,itemId){
 const [[item]]=await c.execute('SELECT id,service_timing,service_status FROM order_items WHERE id=? FOR UPDATE',[itemId]);
 if(!item||item.service_timing!=='NOW'||item.service_status!=='WAITING')return false;
 const [restante]=await c.execute("SELECT id FROM kds_tasks WHERE order_item_id=? AND status<>'DONE' FOR UPDATE",[itemId]);
 if(restante.length)return false;
 await c.execute("UPDATE order_items SET service_status='READY',service_ready_at=NOW() WHERE id=? AND service_status='WAITING'",[itemId]);
 return true;
}

async function liberarConferencia({orderId: pedidoId,userId: usuarioId}) {
 return transacao(async c=>{
  const [[o]]=await c.execute('SELECT id,status,channel FROM orders WHERE id=? FOR UPDATE',[pedidoId]);
  if(!o)falhar('INVALID_INPUT',404);
  if(o.status!=='EXPEDITION')falhar('INVALID_INPUT',409);
  await c.execute("UPDATE orders SET status='RELEASED',released_at=NOW() WHERE id=?",[pedidoId]);
  await c.execute("UPDATE order_items SET service_status='READY',service_ready_at=COALESCE(service_ready_at,NOW()) WHERE order_id=? AND service_status='WAITING'",[pedidoId]);
  if(o.channel==='DELIVERY')await c.execute("INSERT INTO deliveries(order_id,status) VALUES(?,'WAITING') ON DUPLICATE KEY UPDATE order_id=order_id",[pedidoId]);
  await registrarAuditoria(c,usuarioId,'EXPEDITION_RELEASED','ORDER',pedidoId,{});
  return{ok:true};
 });
}

export { liberarConferencia as releaseExpedition };

async function confirmarItemServido({itemId,userId: usuarioId,register: caixa=null}) {
 itemId=inteiroPositivo(itemId);
 return transacao(async c=>{
  const [[item]]=await c.execute('SELECT oi.id,oi.order_id,oi.service_timing,oi.service_status,o.status order_status,o.channel,t.floor FROM order_items oi JOIN orders o ON o.id=oi.order_id LEFT JOIN tables t ON t.id=o.table_id WHERE oi.id=? FOR UPDATE',[itemId]);
  if(caixa&&caixa!==item?.floor)falhar('WRONG_REGISTER',409);
  if(!item||!tableDeliveryChannel(item.channel))falhar('ORDER_CHANNEL_INVALID',409);
  if(['CANCELLED','FINALIZED','DELIVERED'].includes(item.order_status)||item.service_status!=='READY')falhar('SERVICE_ITEM_NOT_READY',409);
  await c.execute("UPDATE order_items SET service_status='DELIVERED',service_delivered_at=NOW(),service_delivered_by=? WHERE id=? AND service_status='READY'",[usuarioId,itemId]);
  const [aberto]=await c.execute("SELECT id FROM order_items WHERE order_id=? AND service_status<>'DELIVERED' FOR UPDATE",[item.order_id]);
  let orderDelivered=false;
  if(aberto.length===0){await c.execute("UPDATE orders SET status='DELIVERED',delivered_at=COALESCE(delivered_at,NOW()) WHERE id=? AND status NOT IN('CANCELLED','FINALIZED')",[item.order_id]);orderDelivered=true;}
  await registrarAuditoria(c,usuarioId,'SERVICE_ITEM_DELIVERED','ORDER_ITEM',itemId,{orderId:item.order_id,serviceTiming:item.service_timing});
  return{ok:true,orderDelivered};
 });
}

export { confirmarItemServido as confirmServiceItemDelivery };

async function confirmarEntregaNaMesa({orderId: pedidoId,userId: usuarioId,register: caixa=null}) {
 return transacao(async c=>{
  const [[o]]=await c.execute('SELECT o.id,o.status,o.channel,t.floor FROM orders o LEFT JOIN tables t ON t.id=o.table_id WHERE o.id=? FOR UPDATE',[pedidoId]);
  if(caixa&&caixa!==o?.floor)falhar('WRONG_REGISTER',409);
  if(!o)falhar('INVALID_INPUT',404);
  if(!tableDeliveryChannel(o.channel))falhar('ORDER_CHANNEL_INVALID',409);
  if(o.status!=='RELEASED')falhar('EXPEDITION_REQUIRED',409);
  await c.execute("UPDATE order_items SET service_status='DELIVERED',service_delivered_at=COALESCE(service_delivered_at,NOW()),service_delivered_by=COALESCE(service_delivered_by,?) WHERE order_id=? AND service_status<>'DELIVERED'",[usuarioId,pedidoId]);
  await c.execute("UPDATE orders SET status='DELIVERED',delivered_at=NOW() WHERE id=?",[pedidoId]);
  await registrarAuditoria(c,usuarioId,'ORDER_DELIVERED','ORDER',pedidoId,{});
  return{ok:true};
 });
}

export { confirmarEntregaNaMesa as confirmTableDelivery };

async function registrarAuditoria(c,usuarioId,acao,entityType,entityId,dados){await c.execute('INSERT INTO audit_log(user_id,action,entity_type,entity_id,data_json,created_at) VALUES(?,?,?,?,?,NOW())',[usuarioId,acao,entityType,String(entityId),JSON.stringify(dados)]);}
async function assertChannelOpen(c,canal){const [linhas]=await c.execute('SELECT day_of_week,open_time,close_time FROM operation_schedule WHERE channel=? AND active=1',[canal]);if(!linhas.length)falhar('MENU_CLOSED',409);const windows=linhas.map(r=>({day:Number(r.day_of_week),open:String(r.open_time).slice(0,5),close:String(r.close_time).slice(0,5)}));if(!estaNoHorario(new Date(),windows))falhar('MENU_CLOSED',409);}
function parse(v){try{return typeof v==='string'?JSON.parse(v):v}catch{return null}}
function orderIdempotencyPolicy(chaveDosDados,chaveAnteriorDosDados=''){return {storeResponse:({trackingToken: tokenRastreio,...safe})=>safe,restoreResponse:async(safe,c)=>{const [[linha]]=await c.execute('SELECT tracking_cipher FROM orders WHERE id=?',[safe.orderId]);if(!linha?.tracking_cipher)falhar('INTERNAL',500);return {...safe,trackingToken:decifrarJson(linha.tracking_cipher,chaveDosDados,chaveAnteriorDosDados).token};}};}
