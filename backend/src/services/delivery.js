import { pool,tx } from '../db/pool.js';
import { CircuitBreaker } from '../core/circuitBreaker.js';
import { fail } from '../core/errors.js';
import { parseDbJson } from '../core/dbJson.js';
import crypto from 'node:crypto';
import { randomToken,sha256,encryptJson } from '../core/security.js';
import { signDeliveryQuoteToken } from '../core/deliveryQuote.js';
import { createDeliveryOrder } from './orders.js';
import { isWithinSchedule } from '../core/schedule.js';
import { normalizeRouteMetrics } from '../core/deliveryRoute.js';
const cepBreaker=new CircuitBreaker({threshold:3,cooldownMs:60_000});
const routesBreaker=new CircuitBreaker({threshold:3,cooldownMs:60_000});

export function deliveryHealth(){return{cep:cepBreaker.state(),routes:routesBreaker.state()}}
export async function quoteDelivery({demoPoint,cep,number,complement='',reference='',env}){
  const clean=String(cep||'').replace(/\D/g,'');const numberText=String(number||'').trim(),complementText=String(complement||'').trim(),referenceText=String(reference||'').trim();
  if(!env.demoDelivery&&(clean.length!==8||!numberText||numberText.length>30||complementText.length>120||referenceText.length>180))fail('INVALID_INPUT',400);
  const [[setting]]=await pool.execute(`SELECT value_json FROM settings WHERE setting_key='operation'`);const op=setting?parseDbJson(setting.value_json):{};if(op.pauseDelivery!==false)fail('MENU_CLOSED',409);
  const [windows]=await pool.execute(`SELECT day_of_week,open_time,close_time FROM operation_schedule WHERE channel='DELIVERY' AND active=1`);if(!windows.length||!isWithinSchedule(new Date(),windows.map(w=>({day:Number(w.day_of_week),open:String(w.open_time).slice(0,5),close:String(w.close_time).slice(0,5)}))))fail('MENU_CLOSED',409);
  if(env.demoDelivery){
    const point=new Map([['MATRIZ',['Praça da Matriz',2000]],['ESTACAO',['Praça da Estação',3000]]]).get(demoPoint);
    if(!point)fail('INVALID_INPUT',400);
    const [street,distance]=point;
    const address={demo:true,street,number:'s/n',neighborhood:'Centro',city:'Lorena',state:'SP',formatted:street+', Centro, Lorena, SP',reference:'Simulação. Não realizar entrega.'};
    return saveQuote({distance,durationSeconds:600,address,op,env});
  }
  if(!cepBreaker.canCall()||!routesBreaker.canCall())fail('INVALID_QUOTE',503);
  let via;
  try{const r=await fetch(`https://viacep.com.br/ws/${clean}/json/`,{redirect:'error',signal:AbortSignal.timeout(4500)});if(!r.ok)throw new Error('ViaCEP');via=await r.json();if(via.erro)fail('INVALID_INPUT',400);cepBreaker.success()}catch(e){if(e?.code==='INVALID_INPUT')throw e;cepBreaker.failure();fail('INVALID_QUOTE',503)}
  if(String(via.localidade).toLowerCase()!=='lorena'||String(via.uf).toUpperCase()!=='SP')fail('DELIVERY_CITY',409);
  if(!env.googleRoutesKey)fail('INVALID_QUOTE',503);
  const destination=`${via.logradouro}, ${numberText}${complementText?` - ${complementText}`:''}, ${via.bairro}, Lorena - SP, ${via.cep}`;
  let metrics;
  try{const r=await fetch('https://routes.googleapis.com/directions/v2:computeRoutes',{redirect:'error',method:'POST',headers:{'Content-Type':'application/json','X-Goog-Api-Key':env.googleRoutesKey,'X-Goog-FieldMask':'routes.distanceMeters,routes.duration'},body:JSON.stringify({origin:{address:env.deliveryOrigin},destination:{address:destination},travelMode:'DRIVE',routingPreference:'TRAFFIC_AWARE',languageCode:'pt-BR',units:'METRIC'}),signal:AbortSignal.timeout(6000)});if(!r.ok)throw new Error(`Routes ${r.status}`);const data=await r.json();metrics=normalizeRouteMetrics(data.routes?.[0]);routesBreaker.success()}catch(e){if(e?.code==='INVALID_QUOTE'){routesBreaker.failure();throw e;}routesBreaker.failure();fail('INVALID_QUOTE',503)}
  const {distanceMeters:distance,durationSeconds}=metrics;
  const address={cep:via.cep,street:via.logradouro,neighborhood:via.bairro,city:'Lorena',state:'SP',number:numberText,complement:complementText,reference:referenceText,formatted:destination};
  return saveQuote({distance,durationSeconds,address,op,env});
}
async function saveQuote({distance,durationSeconds,address,op,env}){
  if(distance>Number(op.deliveryRadiusKm||8)*1000)fail('DELIVERY_OUT_OF_RANGE',409);
  const fee=Number(op.deliveryBaseCents||0)+Math.ceil(distance/1000*Number(op.deliveryPerKmCents||0));const quoteId=crypto.randomUUID(),nonce=randomToken(18),token=signDeliveryQuoteToken({quoteId,nonce,secret:env.sessionSecret});const minutes=Math.max(5,Math.min(30,Number(op.quoteMinutes||15)));
  await pool.execute(`INSERT INTO delivery_quotes(id,quote_hash,address_cipher,distance_meters,duration_seconds,fee_cents,expires_at,created_at) VALUES(?,?,?,?,?,?,DATE_ADD(NOW(),INTERVAL ? MINUTE),NOW())`,[quoteId,sha256(token),encryptJson(address,env.dataKey),distance,durationSeconds,fee,minutes]);
  return{quoteToken:token,feeCents:fee,distanceMeters:distance,durationSeconds,expiresInSeconds:minutes*60,address:{...address,reference:address.reference}};
}
export async function createQuotedDelivery({quoteToken,payload,idempotencyKey,env}){return createDeliveryOrder({quoteToken,payload,idempotencyKey,dataKey:env.dataKey,previousDataKey:env.previousDataKey,quoteSecret:env.sessionSecret});}
