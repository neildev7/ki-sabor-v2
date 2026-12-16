import test from 'node:test';import assert from 'node:assert/strict';import {hashPin,verifyPin,encryptJson,decryptJson,sha256} from '../src/core/security.js';import {computePizzaPrice,computeOrderTotal} from '../src/core/pricing.js';import {isWithinSchedule} from '../src/core/schedule.js';import {MemoryLimiter} from '../src/core/rateLimiter.js';import {loadEnv,validateProductionEnv,normalizeOrigin,isPublicProductionOrigin} from '../src/config/env.js';import {qrSvg} from '../src/core/qr.js';import {inspectImage} from '../src/core/images.js';import crypto from 'node:crypto';
import { productionPlan } from '../src/core/production.js';
import { withIdempotency } from '../src/core/idempotency.js';
import { parserError,normalizeRequestId } from '../src/middleware/http.js';
import { asPublicError } from '../src/core/errors.js';
import { signDeliveryQuoteToken,verifyDeliveryQuoteToken,tableDeliveryChannel } from '../src/core/deliveryQuote.js';
import { deliveryRegionKey,assertSameDeliveryRegion } from '../src/core/deliveryBatch.js';
import { normalizeRouteMetrics } from '../src/core/deliveryRoute.js';
import { deliveryConfigurationReady } from '../src/core/operationPolicy.js';
import { assertDeviceTypeForRole } from '../src/core/deviceHeartbeat.js';
import { assertHalfHalfEnabled } from '../src/core/halfHalf.js';
import { assertCents } from '../src/core/money.js';
import { oneOf } from '../src/core/input.js';
import { normalizeOrderItemInput } from '../src/core/orderInput.js';
import { parseMigrationDdl,preflightMigrationSequence } from '../src/core/migrationPreflight.js';
const key=Buffer.alloc(32,7).toString('base64'),prev=Buffer.alloc(32,8).toString('base64');
test('PIN scrypt valida correto',async()=>{const h=await hashPin('123456');assert.equal(await verifyPin('123456',h),true);assert.equal(await verifyPin('123457',h),false)});
test('PIN menor que 6 falha',async()=>{await assert.rejects(()=>hashPin('12345'))});
test('AES-GCM roundtrip',()=>{const x=encryptJson({a:1},key);assert.deepEqual(decryptJson(x,key),{a:1})});
test('AES aceita chave anterior',()=>{const x=encryptJson({a:2},prev);assert.deepEqual(decryptJson(x,key,prev),{a:2})});
test('SHA256 determinístico',()=>assert.equal(sha256('x'),sha256('x')));
test('meio a meio usa maior preço e maior adicional',()=>{const r=computePizzaPrice({flavors:[{id:1,basePriceCents:5000,kind:'SAVORY'},{id:2,basePriceCents:6500,kind:'SAVORY'}],sizeCode:'G',sizesByFlavor:{'1':{G:{extraCents:1000,available:true}},'2':{G:{extraCents:1600,available:true}}},quantity:2});assert.deepEqual(r,{unitCents:8100,totalCents:16200})});
test('borda recheada entra no preço validado pelo servidor',()=>{const r=computePizzaPrice({flavors:[{id:1,basePriceCents:5200,kind:'SAVORY'}],sizeCode:'G',sizesByFlavor:{'1':{G:{extraCents:0,available:true}}},quantity:2,crustCents:1200});assert.deepEqual(r,{unitCents:6400,totalCents:12800})});
test('meio a meio exige produtos habilitados',()=>{assert.doesNotThrow(()=>assertHalfHalfEnabled([{half_half_enabled:1},{half_half_enabled:1}]));assert.throws(()=>assertHalfHalfEnabled([{half_half_enabled:1},{half_half_enabled:0}]))});
test('doce+salgada bloqueada',()=>assert.throws(()=>computePizzaPrice({flavors:[{id:1,basePriceCents:1,kind:'SAVORY'},{id:2,basePriceCents:1,kind:'SWEET'}],sizeCode:'M',sizesByFlavor:{'1':{M:{extraCents:0,available:true}},'2':{M:{extraCents:0,available:true}}}})));
test('tamanho precisa existir para ambos',()=>assert.throws(()=>computePizzaPrice({flavors:[{id:1,basePriceCents:1,kind:'SAVORY'},{id:2,basePriceCents:1,kind:'SAVORY'}],sizeCode:'M',sizesByFlavor:{'1':{M:{extraCents:0,available:true}},'2':{M:{extraCents:0,available:false}}}})));
test('entrada de item é normalizada antes do SQL',()=>{
  assert.deepEqual(normalizeOrderItemInput({flavorIds:['2','5'],sizeCode:' g ',quantity:'2',notes:' sem cebola ',crustId:'3'}),{ids:[2,5],sizeCode:'G',quantity:2,notes:' sem cebola ',crustId:3,sliceCounts:null,serviceTiming:'WITH_PIZZA'});
  assert.equal(normalizeOrderItemInput({flavorIds:[2],sizeCode:'G',serviceTiming:'now'}).serviceTiming,'NOW');
  assert.equal(normalizeOrderItemInput({flavorIds:[2],sizeCode:'G'}).crustId,null);
  for(const bad of [null,{flavorIds:[0],sizeCode:'M'},{flavorIds:[1,1],sizeCode:'M'},{flavorIds:[1],sizeCode:''},{flavorIds:[1],sizeCode:'M',quantity:21},{flavorIds:[1],sizeCode:'M',crustId:0},{flavorIds:[1],sizeCode:'M',serviceTiming:'LATER'}])assert.throws(()=>normalizeOrderItemInput(bad),e=>e?.code==='INVALID_INPUT');
});
test('total em centavos',()=>assert.equal(computeOrderTotal([{totalCents:1000},{totalCents:2500}],500),4000));
test('agenda atravessa meia-noite',()=>{const w=[{day:6,open:'18:00',close:'00:30'}];assert.equal(isWithinSchedule(new Date('2026-09-06T00:15:00-03:00'),w),true)});
test('rate limiter limita e tem teto',()=>{const l=new MemoryLimiter({limit:2,maxKeys:2});assert.equal(l.hit('a',0).allowed,true);assert.equal(l.hit('a',1).allowed,true);assert.equal(l.hit('a',2).allowed,false);l.hit('b');l.hit('c');assert.equal(l.map.size,2)});
test('produção recusa Node major diferente de 24',()=>{const env=loadEnv({NODE_ENV:'development',APP_ORIGIN:'https://kisabor.com.br',DEPLOY_DOMAIN:'kisabor.com.br',DB_USER:'app',DB_PASSWORD:'1234567890123456',SESSION_SECRET:'x'.repeat(60),DATA_ENCRYPTION_KEY:key,TRUST_PROXY:'1'});assert.throws(()=>validateProductionEnv(env,'22'),/Node 24/)});
test('desenvolvimento aceita ambiente mínimo',()=>assert.equal(loadEnv({NODE_ENV:'development'}).port,3000));

test('QR SVG é determinístico e mantém baseline validado',()=>{const svg=qrSvg('https://kisabor.example/#token=ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_');assert.equal(crypto.createHash('sha256').update(svg).digest('hex'),'5aa9890b815b2ea792c7b3f962e46bb13e4d62587544575d0c792105207b7540');assert.match(svg,/^<svg/)});
test('QR recusa payload além da capacidade definida',()=>assert.throws(()=>qrSvg('x'.repeat(135))));
test('inspeção PNG valida assinatura e dimensões',()=>{const b=Buffer.alloc(24);Buffer.from([137,80,78,71,13,10,26,10]).copy(b);b.writeUInt32BE(1200,16);b.writeUInt32BE(800,20);assert.deepEqual(inspectImage(b,'image/png'),{mime:'image/png',ext:'png',width:1200,height:800})});
test('imagem com MIME divergente é recusada',()=>{const b=Buffer.alloc(24);Buffer.from([137,80,78,71,13,10,26,10]).copy(b);b.writeUInt32BE(100,16);b.writeUInt32BE(100,20);assert.throws(()=>inspectImage(b,'image/jpeg'))});

test('roteamento de produção respeita estação e pré-preparo',()=>{
  assert.deepEqual(productionPlan([{station:'PIZZAIOLO',requires_prep:1}]),{makeStation:'PIZZAIOLO',needsPrep:true,prepStation:'KITCHEN'});
  assert.deepEqual(productionPlan([{station:'KITCHEN',requires_prep:1}]),{makeStation:'KITCHEN',needsPrep:false,prepStation:null});
  assert.deepEqual(productionPlan([{station:'BAR',requires_prep:0}]),{makeStation:'BAR',needsPrep:false,prepStation:null});
});

test('meio a meio não mistura estações de produção',()=>{
  assert.throws(()=>productionPlan([{station:'PIZZAIOLO'},{station:'KITCHEN'}]),e=>e?.code==='HALF_HALF_INCOMPATIBLE');
});

test('produção exige chaves separadas e AES-256 em base64',()=>{
  const base=loadEnv({NODE_ENV:'development',APP_ORIGIN:'https://kisabor.com.br',DEPLOY_DOMAIN:'kisabor.com.br',DB_USER:'app',DB_PASSWORD:'1234567890123456',SESSION_SECRET:'s'.repeat(60),DATA_ENCRYPTION_KEY:key,TRUST_PROXY:'1'});
  assert.doesNotThrow(()=>validateProductionEnv(base,'24'));
  assert.throws(()=>validateProductionEnv({...base,previousDataKey:key},'24'),/must differ/);
  assert.throws(()=>validateProductionEnv({...base,dataKey:'fraca'},'24'),/32 bytes/);
});

import { inactivityMinutes } from '../src/core/sessionPolicy.js';
test('sessão usa timeout por inatividade menor para Gerente/Caixa',()=>{
  assert.equal(inactivityMinutes('MANAGER'),60);
  assert.equal(inactivityMinutes('CASHIER'),60);
  assert.equal(inactivityMinutes('KITCHEN'),480);
  assert.equal(inactivityMinutes('PIZZAIOLO'),480);
});


test('cotação delivery exige assinatura válida e preserva quoteId',()=>{
  const quoteId='550e8400-e29b-41d4-a716-446655440000';
  const secret='segredo-de-cotacao-'.repeat(4);
  const token=signDeliveryQuoteToken({quoteId,nonce:'ABCDEFGHIJKLMNOPQR',secret});
  assert.deepEqual(verifyDeliveryQuoteToken(token,secret),{quoteId,nonce:'ABCDEFGHIJKLMNOPQR'});
  assert.throws(()=>verifyDeliveryQuoteToken(`${token.slice(0,-1)}x`,secret));
});

test('entrega pelo salão aceita somente mesa e pedido assistido',()=>{
  assert.equal(tableDeliveryChannel('TABLE'),true);
  assert.equal(tableDeliveryChannel('ASSISTED'),true);
  for(const channel of ['DELIVERY','PICKUP','COUNTER','PHONE'])assert.equal(tableDeliveryChannel(channel),false);
});


test('APP_ORIGIN é normalizada e rejeita path/query',()=>{
  assert.equal(normalizeOrigin('https://pedido.kisabor.com.br/'),'https://pedido.kisabor.com.br');
  assert.equal(normalizeOrigin('https://pedido.kisabor.com.br:8443/'),'https://pedido.kisabor.com.br:8443');
  assert.throws(()=>normalizeOrigin('https://pedido.kisabor.com.br/app'),/only scheme/);
  assert.throws(()=>normalizeOrigin('https://pedido.kisabor.com.br/?x=1'),/only scheme/);
});

test('checklist de domínio distingue público de reservado/LAN',()=>{
  assert.equal(isPublicProductionOrigin('https://pedido.kisabor.com.br'),true);
  for(const value of ['https://gate.kisabor.test','https://x.invalid','https://localhost','https://192.168.1.10','https://10.0.0.1','http://pedido.kisabor.com.br'])assert.equal(isPublicProductionOrigin(value),false,value);
});


test('produção exige DEPLOY_DOMAIN igual ao hostname do APP_ORIGIN',()=>{
  const base=loadEnv({NODE_ENV:'development',APP_ORIGIN:'https://pedido.kisabor.com.br:8443',DEPLOY_DOMAIN:'pedido.kisabor.com.br',DB_USER:'app',DB_PASSWORD:'1234567890123456',SESSION_SECRET:'s'.repeat(60),DATA_ENCRYPTION_KEY:key,TRUST_PROXY:'1'});
  assert.doesNotThrow(()=>validateProductionEnv(base,'24'));
  assert.throws(()=>validateProductionEnv({...base,deployDomain:'outro.kisabor.com.br'},'24'),/DEPLOY_DOMAIN/);
});


test('duplicidade de banco vira 409 público sem SQL',()=>{
  assert.deepEqual(asPublicError(Object.assign(new Error('Duplicate entry 123 for key users.login_code'),{code:'ER_DUP_ENTRY'})),{status:409,body:{error:'DUPLICATE',message:'Este registro já existe.'}});
});

test('erros de parser HTTP não viram 500',()=>{
  assert.deepEqual(parserError(Object.assign(new Error(),{status:413,type:'entity.too.large'})),{status:413,code:'PAYLOAD_TOO_LARGE'});
  assert.deepEqual(parserError(Object.assign(new SyntaxError('bad json'),{status:400,type:'entity.parse.failed'})),{status:400,code:'INVALID_JSON'});
  assert.deepEqual(parserError(Object.assign(new Error(),{status:415,type:'charset.unsupported'})),{status:415,code:'UNSUPPORTED_BODY'});
  assert.equal(parserError(new Error('x')),null);
});


test('idempotência pode omitir segredo da resposta persistida',async()=>{
  let stored=null;
  const conn={execute:async(sql,args)=>{if(sql.startsWith('INSERT INTO idempotency_keys'))return[{}];if(sql.startsWith('UPDATE idempotency_keys')){stored=JSON.parse(args[0]);return[{}]}throw new Error(`SQL inesperado: ${sql}`)}};
  const response=await withIdempotency(conn,{scope:'TEST',key:'1234567890123456',payload:{x:1},storeResponse:({secret,...safe})=>safe},async()=>({id:7,secret:'nao-persistir'}));
  assert.deepEqual(response,{id:7,secret:'nao-persistir'});assert.deepEqual(stored,{id:7});
});


test('preflight de migration bloqueia DDL estrutural conflitante antes de executar',()=>{
  const clean={tables:new Map([['products',{columns:new Set(['id','kind','station']),indexes:new Set(['primary'])}]])};
  assert.doesNotThrow(()=>preflightMigrationSequence({schema:clean,migrations:[{name:'007.sql',sql:"ALTER TABLE products ADD COLUMN half_half_enabled TINYINT(1) NOT NULL DEFAULT 0 AFTER kind;"}]}));
  assert.doesNotThrow(()=>preflightMigrationSequence({schema:clean,migrations:[{name:'012.sql',sql:"ALTER TABLE products MODIFY COLUMN station ENUM('KITCHEN','PIZZAIOLO','BAR') NOT NULL DEFAULT 'PIZZAIOLO';"}]}));
  const drift={tables:new Map([['products',{columns:new Set(['id','kind','half_half_enabled']),indexes:new Set(['primary'])}]])};
  assert.throws(()=>preflightMigrationSequence({schema:drift,migrations:[{name:'007.sql',sql:"ALTER TABLE products ADD COLUMN half_half_enabled TINYINT(1) NOT NULL DEFAULT 0 AFTER kind;"}]}),/já existe/);
  assert.throws(()=>parseMigrationDdl('ALTER TABLE products DROP COLUMN kind;'),/não suportada/);
});

test('preflight aceita FK adicionada em tabela existente e bloqueia constraint duplicada',()=>{
  const schema={tables:new Map([
    ['order_items',{columns:new Set(['id']),indexes:new Set(['primary']),constraints:new Set()}],
    ['crust_options',{columns:new Set(['id']),indexes:new Set(['primary']),constraints:new Set()}],
  ])};
  const migration={name:'008.sql',sql:'ALTER TABLE order_items ADD COLUMN crust_option_id BIGINT UNSIGNED NULL, ADD CONSTRAINT fk_order_items_crust FOREIGN KEY(crust_option_id) REFERENCES crust_options(id);'};
  assert.doesNotThrow(()=>preflightMigrationSequence({schema,migrations:[migration]}));
  const drift={tables:new Map([
    ['order_items',{columns:new Set(['id']),indexes:new Set(['primary']),constraints:new Set(['fk_order_items_crust'])}],
    ['crust_options',{columns:new Set(['id']),indexes:new Set(['primary']),constraints:new Set()}],
  ])};
  assert.throws(()=>preflightMigrationSequence({schema:drift,migrations:[migration]}),/constraint .* já existe/);
});

test('lote delivery exige mesma região no backend',()=>{
  assert.equal(deliveryRegionKey({neighborhood:'Vila São João'}),'VILA SAO JOAO');
  assert.equal(assertSameDeliveryRegion([{neighborhood:'Centro'},{neighborhood:' centro '}]),'CENTRO');
  assert.throws(()=>assertSameDeliveryRegion([{neighborhood:'Centro'},{neighborhood:'Cecap'}]));
  assert.throws(()=>assertSameDeliveryRegion([{neighborhood:''}]));
});


test('Google Routes só aceita métricas positivas e inteiras',()=>{
  assert.deepEqual(normalizeRouteMetrics({distanceMeters:4321,duration:'615.2s'}),{distanceMeters:4321,durationSeconds:616});
  for(const bad of [{},{distanceMeters:0,duration:'10s'},{distanceMeters:12.5,duration:'10s'},{distanceMeters:100,duration:'0s'},{distanceMeters:100,duration:'abc'}])assert.throws(()=>normalizeRouteMetrics(bad),e=>e?.code==='INVALID_QUOTE'&&e?.status===503);
});


test('delivery só pode ficar ativo com Google Routes configurado',()=>{
  assert.equal(deliveryConfigurationReady({pauseDelivery:true},''),true);
  assert.equal(deliveryConfigurationReady({pauseDelivery:false},''),false);
  assert.equal(deliveryConfigurationReady({pauseDelivery:false},'chave-configurada'),true);
});


test('heartbeat não permite falsificar tipo de dispositivo por papel',()=>{
  for(const [role,type] of Object.entries({MANAGER:'PDV',CASHIER:'PDV',KITCHEN:'KITCHEN',PIZZAIOLO:'PIZZAIOLO',BAR:'BAR',EXPEDITION:'EXPEDITION',WAITER:'WAITER',DELIVERY:'DELIVERY',COURIER:'COURIER'}))assert.equal(assertDeviceTypeForRole(role,type),type);
  assert.throws(()=>assertDeviceTypeForRole('WAITER','KITCHEN'),e=>e?.code==='INVALID_INPUT'&&e?.status===400);
  assert.throws(()=>assertDeviceTypeForRole('COURIER','PDV'),e=>e?.code==='INVALID_INPUT'&&e?.status===400);
});


test('limite monetário central rejeita valor acima do motor de preço',()=>{
  assert.equal(assertCents(10_000_000),10_000_000);
  assert.throws(()=>assertCents(10_000_001),e=>e?.code==='INVALID_INPUT');
});

test('enum administrativo rejeita kind/station desconhecidos',()=>{
  assert.equal(oneOf('SWEET',['SAVORY','SWEET']),'SWEET');
  assert.equal(oneOf('KITCHEN',['KITCHEN','PIZZAIOLO','BAR']),'KITCHEN');
  for(const bad of ['sweet','DRINK','',null,undefined])assert.throws(()=>oneOf(bad,['SAVORY','SWEET']),e=>e?.code==='INVALID_INPUT');
});

test('X-Request-Id só aceita formato seguro e limitado',()=>{
  assert.equal(normalizeRequestId('abc-DEF_123:trace.9','fallback'),'abc-DEF_123:trace.9');
  for(const bad of [' bad','bad value','x\nInjected: 1','ábc','x'.repeat(81),''])assert.equal(normalizeRequestId(bad,'fallback'),'fallback');
});

test('até quatro sabores e fatias validadas',()=>{
  const input=normalizeOrderItemInput({flavorIds:[1,2,3,4],sliceCounts:[2,2,2,2],sizeCode:'G'});
  assert.deepEqual(input.sliceCounts,[2,2,2,2]);
  assert.throws(()=>normalizeOrderItemInput({flavorIds:[1,2,3],sizeCode:'G'}));
  assert.throws(()=>normalizeOrderItemInput({flavorIds:[1,2],sliceCounts:[4,-4],sizeCode:'G'}));
  assert.throws(()=>normalizeOrderItemInput({flavorIds:[1,2,3,4,5],sliceCounts:[1,1,1,1,4],sizeCode:'G'}));
  assert.doesNotThrow(()=>assertHalfHalfEnabled([{half_half_enabled:1},{half_half_enabled:1},{half_half_enabled:1}]));
  assert.throws(()=>assertHalfHalfEnabled([{half_half_enabled:1},{half_half_enabled:0},{half_half_enabled:1}]));
});
test('preço considera o sabor com maior preço final por tamanho, não soma máximos isolados',()=>{
  const flavors=[{id:1,kind:'SAVORY',basePriceCents:7000},{id:2,kind:'SAVORY',basePriceCents:5000},{id:3,kind:'SAVORY',basePriceCents:6000}];
  const sizesByFlavor={'1':{G:{extraCents:0,available:true}},'2':{G:{extraCents:1500,available:true}},'3':{G:{extraCents:200,available:true}}};
  const result=computePizzaPrice({flavors,sizeCode:'G',sizesByFlavor,crustCents:800});
  assert.deepEqual(result,{unitCents:7800,totalCents:7800});
});
