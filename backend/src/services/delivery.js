import { pool as conexoes,tx as transacao } from '../db/pool.js';
import { CircuitBreaker as ProtecaoContraFalhas } from '../core/circuitBreaker.js';
import { fail as falhar } from '../core/errors.js';
import { parseDbJson as interpretarJsonDoBanco } from '../core/dbJson.js';
import crypto from 'node:crypto';
import { randomToken as gerarTokenAleatorio,sha256,encryptJson as cifrarJson } from '../core/security.js';
import { signDeliveryQuoteToken } from '../core/deliveryQuote.js';
import { createDeliveryOrder as criarPedidoParaEntrega } from './orders.js';
import { isWithinSchedule as estaNoHorario } from '../core/schedule.js';
import { serviceCity as cidadeAtendida, streetAtCep as ruaDoCep } from '../core/serviceArea.js';
import { normalizeRouteMetrics as normalizarMetricasDaRota } from '../core/deliveryRoute.js';
const cepBreaker=new ProtecaoContraFalhas({threshold:3,cooldownMs:60_000});
const routesBreaker=new ProtecaoContraFalhas({threshold:3,cooldownMs:60_000});

export function deliveryHealth(){return{cep:cepBreaker.state(),routes:routesBreaker.state()}}

async function cotarEntrega(
  {demoPoint,cep,number: numero,street: rua,complement='',reference='',env: ambiente},
  solicitar=fetch
) {
  const numberText=String(numero||'').trim(),complementText=String(complement||'').trim(),referenceText=String(reference||'').trim();
  if(!ambiente.demoDelivery&&(!/^(?=.{1,30}$)(?:[0-9]+[a-zA-Z]?|s\/n)(?: [a-zA-Z])?$/i.test(numberText)||complementText.length>120||referenceText.length>180))falhar('INVALID_INPUT',400);
  const [[configuracao]]=await conexoes.execute(`SELECT value_json FROM settings WHERE setting_key='operation'`);const operacao=configuracao?interpretarJsonDoBanco(configuracao.value_json):{};if(operacao.pauseDelivery!==false)falhar('MENU_CLOSED',409);
  const [windows]=await conexoes.execute(`SELECT day_of_week,open_time,close_time FROM operation_schedule WHERE channel='DELIVERY' AND active=1`);if(!windows.length||!estaNoHorario(new Date(),windows.map(w=>({day:Number(w.day_of_week),open:String(w.open_time).slice(0,5),close:String(w.close_time).slice(0,5)}))))falhar('MENU_CLOSED',409);
  if(ambiente.demoDelivery){
    const point=new Map([['MATRIZ',['Praça da Matriz',2000]],['ESTACAO',['Praça da Estação',3000]]]).get(demoPoint);
    if(!point)falhar('INVALID_INPUT',400);
    const [rua,distancia]=point;
    const endereco={demo:true,street: rua,number:'s/n',neighborhood:'Centro',city:'Lorena',state:'SP',formatted:rua+', Centro, Lorena, SP',reference:'Simulação. Não realizar entrega.'};
    return saveQuote({distance: distancia,durationSeconds:600,address: endereco,op: operacao,env: ambiente});
  }
  if(!routesBreaker.canCall()||!ambiente.googleRoutesKey)falhar('INVALID_QUOTE',503);
  const via=await consultarCepAtendido(cep,solicitar);
  const ruaDoEndereco=ruaDoCep(via,rua);
  const destino=[ruaDoEndereco,numberText,via.bairro,via.city+' - SP',via.cep,'Brasil'].filter(Boolean).join(', ');
  let metrics;
  try{const r=await solicitar('https://routes.googleapis.com/directions/v2:computeRoutes',{redirect:'error',method:'POST',headers:{'Content-Type':'application/json','X-Goog-Api-Key':ambiente.googleRoutesKey,'X-Goog-FieldMask':'routes.distanceMeters,routes.duration'},body:JSON.stringify({origin:{address:ambiente.deliveryOrigin},destination:{address:destino},travelMode:'DRIVE',routingPreference:'TRAFFIC_AWARE',languageCode:'pt-BR',units:'METRIC'}),signal:AbortSignal.timeout(6000)});if(!r.ok)throw new Error(`Routes ${r.status}`);const dados=await r.json();metrics=normalizarMetricasDaRota(dados.routes?.[0]);routesBreaker.success()}catch(e){if(e?.code==='INVALID_QUOTE'){routesBreaker.failure();throw e;}routesBreaker.failure();falhar('INVALID_QUOTE',503)}
  const {distanceMeters:distancia,durationSeconds: duracaoEmSegundos}=metrics;
  const endereco={cep:via.cep,street:ruaDoEndereco,neighborhood:via.bairro,city:via.city,state:'SP',number:numberText,complement:complementText,reference:referenceText,formatted:destino};
  return saveQuote({distance: distancia,durationSeconds: duracaoEmSegundos,address: endereco,op: operacao,env: ambiente});
}

export { cotarEntrega as quoteDelivery };

async function consultarCepAtendido(cep, solicitar=fetch) {
  const clean=String(cep||'').trim().replace('-','');
  if(!/^\d{8}$/.test(clean))falhar('INVALID_INPUT',400);
  if(!cepBreaker.canCall())falhar('INVALID_QUOTE',503);
  let via;
  try{
    const resposta=await solicitar(`https://viacep.com.br/ws/${clean}/json/`,{redirect:'error',signal:AbortSignal.timeout(4500)});
    if(!resposta.ok)throw new Error('ViaCEP');
    via=await resposta.json();
    cepBreaker.success();
  }catch{
    cepBreaker.failure();
    falhar('INVALID_QUOTE',503);
  }
  if(!via||via.erro||String(via.cep||'').replace('-','')!==clean)falhar('INVALID_INPUT',400);
  return {...via,city:cidadeAtendida(via)};
}

export { consultarCepAtendido as lookupServiceCep };

async function saveQuote({distance: distancia,durationSeconds: duracaoEmSegundos,address: endereco,op: operacao,env: ambiente}){
  if(distancia>Number(operacao.deliveryRadiusKm||8)*1000)falhar('DELIVERY_OUT_OF_RANGE',409);
  const tarifa=Number(operacao.deliveryBaseCents||0)+Math.ceil(distancia/1000*Number(operacao.deliveryPerKmCents||0));const cotacaoId=crypto.randomUUID(),nonce=gerarTokenAleatorio(18),token=signDeliveryQuoteToken({quoteId: cotacaoId,nonce,secret:ambiente.sessionSecret});const minutos=Math.max(5,Math.min(30,Number(operacao.quoteMinutes||15)));
  await conexoes.execute(`INSERT INTO delivery_quotes(id,quote_hash,address_cipher,distance_meters,duration_seconds,fee_cents,expires_at,created_at) VALUES(?,?,?,?,?,?,DATE_ADD(NOW(),INTERVAL ? MINUTE),NOW())`,[cotacaoId,sha256(token),cifrarJson(endereco,ambiente.dataKey),distancia,duracaoEmSegundos,tarifa,minutos]);
  return {quoteToken:token,feeCents:tarifa,distanceMeters:distancia,durationSeconds: duracaoEmSegundos,expiresInSeconds:minutos*60,address:{...endereco,reference:endereco.reference}};
}

async function criarEntregaCotada(
  {quoteToken: tokenCotacao,payload: dadosPedido,idempotencyKey: chaveIdempotencia,env: ambiente,entrySource}
) {return criarPedidoParaEntrega({quoteToken: tokenCotacao,payload: dadosPedido,idempotencyKey: chaveIdempotencia,dataKey:ambiente.dataKey,previousDataKey:ambiente.previousDataKey,quoteSecret:ambiente.sessionSecret,entrySource});}

export { criarEntregaCotada as createQuotedDelivery };
