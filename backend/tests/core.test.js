import test from 'node:test';import assert from 'node:assert/strict';import {hashPin as gerarHashDoPin,verifyPin as verificarPin,encryptJson as cifrarJson,decryptJson as decifrarJson,sha256} from '../src/core/security.js';import {computePizzaPrice as calcularPrecoDaPizza,computeOrderTotal as calcularTotalDoPedido} from '../src/core/pricing.js';import {isWithinSchedule as estaNoHorario} from '../src/core/schedule.js';import {MemoryLimiter as LimitadorEmMemoria} from '../src/core/rateLimiter.js';import {loadEnv as carregarAmbiente,validateProductionEnv as validarAmbienteDeProducao,normalizeOrigin as normalizarOrigem,isPublicProductionOrigin as origemPublicaDeProducao} from '../src/config/env.js';import {qrSvg} from '../src/core/qr.js';import {inspectImage} from '../src/core/images.js';import crypto from 'node:crypto';
import { productionPlan as planejarProducao } from '../src/core/production.js';
import { withIdempotency as comIdempotencia } from '../src/core/idempotency.js';
import { parserError as erroDoLeitor,normalizeRequestId as normalizarIdDaRequisicao } from '../src/middleware/http.js';
import { asPublicError as formatarErroPublico } from '../src/core/errors.js';
import { signDeliveryQuoteToken,verifyDeliveryQuoteToken,tableDeliveryChannel } from '../src/core/deliveryQuote.js';
import { deliveryRegionKey as chaveDaRegiaoDeEntrega,assertSameDeliveryRegion as exigirMesmaRegiaoDeEntrega } from '../src/core/deliveryBatch.js';
import { normalizeRouteMetrics as normalizarMetricasDaRota } from '../src/core/deliveryRoute.js';
import { deliveryConfigurationReady } from '../src/core/operationPolicy.js';
import { assertDeviceTypeForRole as validarAparelhoDoPapel } from '../src/core/deviceHeartbeat.js';
import { assertHalfHalfEnabled as validarDivisaoDeSabores } from '../src/core/halfHalf.js';
import { assertCents as validarCentavos } from '../src/core/money.js';
import { oneOf } from '../src/core/input.js';
import { normalizeOrderItemInput as normalizarItemDoPedido } from '../src/core/orderInput.js';
import { parseMigrationDdl as interpretarDdlDaMigracao,preflightMigrationSequence as verificarSequenciaDeMigracoes } from '../src/core/migrationPreflight.js';
const chave=Buffer.alloc(32,7).toString('base64'),prev=Buffer.alloc(32,8).toString('base64');
test('PIN scrypt valida correto',async()=>{const h=await gerarHashDoPin('123456');assert.equal(await verificarPin('123456',h),true);assert.equal(await verificarPin('123457',h),false)});
test('PIN menor que 6 falha',async()=>{await assert.rejects(()=>gerarHashDoPin('12345'))});
test('AES-GCM roundtrip',()=>{const x=cifrarJson({a:1},chave);assert.deepEqual(decifrarJson(x,chave),{a:1})});
test('AES aceita chave anterior',()=>{const x=cifrarJson({a:2},prev);assert.deepEqual(decifrarJson(x,chave,prev),{a:2})});
test('SHA256 determinístico',()=>assert.equal(sha256('x'),sha256('x')));
test('meio a meio usa maior preço e maior adicional',()=>{const r=calcularPrecoDaPizza({flavors:[{id:1,basePriceCents:5000,kind:'SAVORY'},{id:2,basePriceCents:6500,kind:'SAVORY'}],sizeCode:'G',sizesByFlavor:{'1':{G:{extraCents:1000,available:true}},'2':{G:{extraCents:1600,available:true}}},quantity:2});assert.deepEqual(r,{unitCents:8100,totalCents:16200})});
test('borda recheada entra no preço validado pelo servidor',()=>{const r=calcularPrecoDaPizza({flavors:[{id:1,basePriceCents:5200,kind:'SAVORY'}],sizeCode:'G',sizesByFlavor:{'1':{G:{extraCents:0,available:true}}},quantity:2,crustCents:1200});assert.deepEqual(r,{unitCents:6400,totalCents:12800})});
test('meio a meio exige produtos habilitados',()=>{assert.doesNotThrow(()=>validarDivisaoDeSabores([{half_half_enabled:1},{half_half_enabled:1}]));assert.throws(()=>validarDivisaoDeSabores([{half_half_enabled:1},{half_half_enabled:0}]))});
test('doce+salgada bloqueada',()=>assert.throws(()=>calcularPrecoDaPizza({flavors:[{id:1,basePriceCents:1,kind:'SAVORY'},{id:2,basePriceCents:1,kind:'SWEET'}],sizeCode:'M',sizesByFlavor:{'1':{M:{extraCents:0,available:true}},'2':{M:{extraCents:0,available:true}}}})));
test('tamanho precisa existir para ambos',()=>assert.throws(()=>calcularPrecoDaPizza({flavors:[{id:1,basePriceCents:1,kind:'SAVORY'},{id:2,basePriceCents:1,kind:'SAVORY'}],sizeCode:'M',sizesByFlavor:{'1':{M:{extraCents:0,available:true}},'2':{M:{extraCents:0,available:false}}}})));
test('entrada de item é normalizada antes do SQL',()=>{
  assert.deepEqual(normalizarItemDoPedido({flavorIds:['2','5'],sizeCode:' g ',quantity:'2',notes:' sem cebola ',crustId:'3'}),{ids:[2,5],sizeCode:'G',quantity:2,notes:' sem cebola ',crustId:3,sliceCounts:null,serviceTiming:'WITH_PIZZA'});
  assert.equal(normalizarItemDoPedido({flavorIds:[2],sizeCode:'G',serviceTiming:'now'}).serviceTiming,'NOW');
  assert.equal(normalizarItemDoPedido({flavorIds:[2],sizeCode:'G'}).crustId,null);
  for(const bad of [null,{flavorIds:[0],sizeCode:'M'},{flavorIds:[1,1],sizeCode:'M'},{flavorIds:[1],sizeCode:''},{flavorIds:[1],sizeCode:'M',quantity:21},{flavorIds:[1],sizeCode:'M',crustId:0},{flavorIds:[1],sizeCode:'M',serviceTiming:'LATER'}])assert.throws(()=>normalizarItemDoPedido(bad),e=>e?.code==='INVALID_INPUT');
});
test('total em centavos',()=>assert.equal(calcularTotalDoPedido([{totalCents:1000},{totalCents:2500}],500),4000));
test('agenda atravessa meia-noite',()=>{const w=[{day:6,open:'18:00',close:'00:30'}];assert.equal(estaNoHorario(new Date('2026-09-06T00:15:00-03:00'),w),true)});
test('rate limiter limita e tem teto',()=>{const l=new LimitadorEmMemoria({limit:2,maxKeys:2});assert.equal(l.hit('a',0).allowed,true);assert.equal(l.hit('a',1).allowed,true);assert.equal(l.hit('a',2).allowed,false);l.hit('b');l.hit('c');assert.equal(l.map.size,2)});
test('produção recusa Node major diferente de 24',()=>{const ambiente=carregarAmbiente({NODE_ENV:'development',APP_ORIGIN:'https://kisabor.com.br',DEPLOY_DOMAIN:'kisabor.com.br',DB_USER:'app',DB_PASSWORD:'1234567890123456',SESSION_SECRET:'x'.repeat(60),DATA_ENCRYPTION_KEY:chave,TRUST_PROXY:'1'});assert.throws(()=>validarAmbienteDeProducao(ambiente,'22'),/Node 24/)});
test('desenvolvimento aceita ambiente mínimo',()=>assert.equal(carregarAmbiente({NODE_ENV:'development'}).port,3000));

test('QR SVG é determinístico e mantém baseline validado',()=>{const svg=qrSvg('https://kisabor.example/#token=ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_');assert.equal(crypto.createHash('sha256').update(svg).digest('hex'),'5aa9890b815b2ea792c7b3f962e46bb13e4d62587544575d0c792105207b7540');assert.match(svg,/^<svg/)});
test('QR recusa payload além da capacidade definida',()=>assert.throws(()=>qrSvg('x'.repeat(135))));
test('inspeção PNG valida assinatura e dimensões',()=>{const b=Buffer.alloc(24);Buffer.from([137,80,78,71,13,10,26,10]).copy(b);b.writeUInt32BE(1200,16);b.writeUInt32BE(800,20);assert.deepEqual(inspectImage(b,'image/png'),{mime:'image/png',ext:'png',width:1200,height:800})});
test('imagem com MIME divergente é recusada',()=>{const b=Buffer.alloc(24);Buffer.from([137,80,78,71,13,10,26,10]).copy(b);b.writeUInt32BE(100,16);b.writeUInt32BE(100,20);assert.throws(()=>inspectImage(b,'image/jpeg'))});

test('roteamento de produção respeita estação e pré-preparo',()=>{
  assert.deepEqual(planejarProducao([{station:'PIZZAIOLO',requires_prep:1}]),{makeStation:'PIZZAIOLO',needsPrep:true,prepStation:'KITCHEN'});
  assert.deepEqual(planejarProducao([{station:'KITCHEN',requires_prep:1}]),{makeStation:'KITCHEN',needsPrep:false,prepStation:null});
  assert.deepEqual(planejarProducao([{station:'CASHIER',requires_prep:0}]),{makeStation:'CASHIER',needsPrep:false,prepStation:null});
});

test('meio a meio não mistura estações de produção',()=>{
  assert.throws(()=>planejarProducao([{station:'PIZZAIOLO'},{station:'KITCHEN'}]),e=>e?.code==='HALF_HALF_INCOMPATIBLE');
});

test('produção exige chaves separadas e AES-256 em base64',()=>{
  const base=carregarAmbiente({NODE_ENV:'development',APP_ORIGIN:'https://kisabor.com.br',DEPLOY_DOMAIN:'kisabor.com.br',DB_USER:'app',DB_PASSWORD:'1234567890123456',SESSION_SECRET:'s'.repeat(60),DATA_ENCRYPTION_KEY:chave,TRUST_PROXY:'1'});
  assert.doesNotThrow(()=>validarAmbienteDeProducao(base,'24'));
  assert.throws(()=>validarAmbienteDeProducao({...base,previousDataKey:chave},'24'),/precisam ser diferentes/);
  assert.throws(()=>validarAmbienteDeProducao({...base,dataKey:'fraca'},'24'),/32 bytes/);
});

import { inactivityMinutes as minutosDeInatividade } from '../src/core/sessionPolicy.js';
test('sessão usa timeout por inatividade menor para Gerente/Caixa',()=>{
  assert.equal(minutosDeInatividade('MANAGER'),60);
  assert.equal(minutosDeInatividade('CASHIER'),60);
  assert.equal(minutosDeInatividade('KITCHEN'),480);
  assert.equal(minutosDeInatividade('PIZZAIOLO'),480);
});


test('cotação delivery exige assinatura válida e preserva quoteId',()=>{
  const cotacaoId='550e8400-e29b-41d4-a716-446655440000';
  const segredo='segredo-de-cotacao-'.repeat(4);
  const token=signDeliveryQuoteToken({quoteId: cotacaoId,nonce:'ABCDEFGHIJKLMNOPQR',secret: segredo});
  assert.deepEqual(verifyDeliveryQuoteToken(token,segredo),{quoteId: cotacaoId,nonce:'ABCDEFGHIJKLMNOPQR'});
  assert.throws(()=>verifyDeliveryQuoteToken(`${token.slice(0,-1)}x`,segredo));
});

test('entrega pelo salão aceita somente mesa e pedido assistido',()=>{
  assert.equal(tableDeliveryChannel('TABLE'),true);
  assert.equal(tableDeliveryChannel('ASSISTED'),true);
  for(const canal of ['DELIVERY','PICKUP','COUNTER','PHONE'])assert.equal(tableDeliveryChannel(canal),false);
});


test('APP_ORIGIN é normalizada e rejeita path/query',()=>{
  assert.equal(normalizarOrigem('https://pedido.kisabor.com.br/'),'https://pedido.kisabor.com.br');
  assert.equal(normalizarOrigem('https://pedido.kisabor.com.br:8443/'),'https://pedido.kisabor.com.br:8443');
  assert.throws(()=>normalizarOrigem('https://pedido.kisabor.com.br/app'),/apenas protocolo/);
  assert.throws(()=>normalizarOrigem('https://pedido.kisabor.com.br/?x=1'),/apenas protocolo/);
});

test('checklist de domínio distingue público de reservado/LAN',()=>{
  assert.equal(origemPublicaDeProducao('https://pedido.kisabor.com.br'),true);
  for(const valor of ['https://gate.kisabor.test','https://x.invalid','https://localhost','https://192.168.1.10','https://10.0.0.1','http://pedido.kisabor.com.br'])assert.equal(origemPublicaDeProducao(valor),false,valor);
});


test('produção exige DEPLOY_DOMAIN igual ao hostname do APP_ORIGIN',()=>{
  const base=carregarAmbiente({NODE_ENV:'development',APP_ORIGIN:'https://pedido.kisabor.com.br:8443',DEPLOY_DOMAIN:'pedido.kisabor.com.br',DB_USER:'app',DB_PASSWORD:'1234567890123456',SESSION_SECRET:'s'.repeat(60),DATA_ENCRYPTION_KEY:chave,TRUST_PROXY:'1'});
  assert.doesNotThrow(()=>validarAmbienteDeProducao(base,'24'));
  assert.throws(()=>validarAmbienteDeProducao({...base,deployDomain:'outro.kisabor.com.br'},'24'),/DEPLOY_DOMAIN/);
});


test('duplicidade de banco vira 409 público sem SQL',()=>{
  assert.deepEqual(formatarErroPublico(Object.assign(new Error('Duplicate entry 123 for key users.login_code'),{code:'ER_DUP_ENTRY'})),{status:409,body:{error:'DUPLICATE',message:'Este registro já existe.'}});
});

test('erros de parser HTTP não viram 500',()=>{
  assert.deepEqual(erroDoLeitor(Object.assign(new Error(),{status:413,type:'entity.too.large'})),{status:413,code:'PAYLOAD_TOO_LARGE'});
  assert.deepEqual(erroDoLeitor(Object.assign(new SyntaxError('bad json'),{status:400,type:'entity.parse.failed'})),{status:400,code:'INVALID_JSON'});
  assert.deepEqual(erroDoLeitor(Object.assign(new Error(),{status:415,type:'charset.unsupported'})),{status:415,code:'UNSUPPORTED_BODY'});
  assert.equal(erroDoLeitor(new Error('x')),null);
});


test('idempotência pode omitir segredo da resposta persistida',async()=>{
  let stored=null;
  const conn={execute:async(sql,argumentos)=>{if(sql.startsWith('INSERT INTO idempotency_keys'))return[{}];if(sql.startsWith('UPDATE idempotency_keys')){stored=JSON.parse(argumentos[0]);return[{}]}throw new Error(`SQL inesperado: ${sql}`)}};
  const resposta=await comIdempotencia(conn,{scope:'TEST',key:'1234567890123456',payload:{x:1},storeResponse:({secret: segredo,...safe})=>safe},async()=>({id:7,secret:'nao-persistir'}));
  assert.deepEqual(resposta,{id:7,secret:'nao-persistir'});assert.deepEqual(stored,{id:7});
});


test('preflight de migration bloqueia DDL estrutural conflitante antes de executar',()=>{
  const clean={tables:new Map([['products',{columns:new Set(['id','kind','station']),indexes:new Set(['primary'])}]])};
  assert.doesNotThrow(()=>verificarSequenciaDeMigracoes({schema:clean,migrations:[{name:'007.sql',sql:"ALTER TABLE products ADD COLUMN half_half_enabled TINYINT(1) NOT NULL DEFAULT 0 AFTER kind;"}]}));
  assert.doesNotThrow(()=>verificarSequenciaDeMigracoes({schema:clean,migrations:[{name:'012.sql',sql:"ALTER TABLE products MODIFY COLUMN station ENUM('KITCHEN','PIZZAIOLO','BAR') NOT NULL DEFAULT 'PIZZAIOLO';"}]}));
  const drift={tables:new Map([['products',{columns:new Set(['id','kind','half_half_enabled']),indexes:new Set(['primary'])}]])};
  assert.throws(()=>verificarSequenciaDeMigracoes({schema:drift,migrations:[{name:'007.sql',sql:"ALTER TABLE products ADD COLUMN half_half_enabled TINYINT(1) NOT NULL DEFAULT 0 AFTER kind;"}]}),/já existe/);
  assert.throws(()=>interpretarDdlDaMigracao('ALTER TABLE products DROP COLUMN kind;'),/não suportada/);
});

test('preflight aceita FK adicionada em tabela existente e bloqueia constraint duplicada',()=>{
  const esquema={tables:new Map([
    ['order_items',{columns:new Set(['id']),indexes:new Set(['primary']),constraints:new Set()}],
    ['crust_options',{columns:new Set(['id']),indexes:new Set(['primary']),constraints:new Set()}],
  ])};
  const migracao={name:'008.sql',sql:'ALTER TABLE order_items ADD COLUMN crust_option_id BIGINT UNSIGNED NULL, ADD CONSTRAINT fk_order_items_crust FOREIGN KEY(crust_option_id) REFERENCES crust_options(id);'};
  assert.doesNotThrow(()=>verificarSequenciaDeMigracoes({schema: esquema,migrations:[migracao]}));
  const drift={tables:new Map([
    ['order_items',{columns:new Set(['id']),indexes:new Set(['primary']),constraints:new Set(['fk_order_items_crust'])}],
    ['crust_options',{columns:new Set(['id']),indexes:new Set(['primary']),constraints:new Set()}],
  ])};
  assert.throws(()=>verificarSequenciaDeMigracoes({schema:drift,migrations:[migracao]}),/constraint .* já existe/);
});

test('lote delivery exige mesma região no backend',()=>{
  assert.equal(chaveDaRegiaoDeEntrega({neighborhood:'Vila São João'}),'VILA SAO JOAO');
  assert.equal(exigirMesmaRegiaoDeEntrega([{neighborhood:'Centro'},{neighborhood:' centro '}]),'CENTRO');
  assert.throws(()=>exigirMesmaRegiaoDeEntrega([{neighborhood:'Centro'},{neighborhood:'Cecap'}]));
  assert.throws(()=>exigirMesmaRegiaoDeEntrega([{neighborhood:''}]));
});


test('Google Routes só aceita métricas positivas e inteiras',()=>{
  assert.deepEqual(normalizarMetricasDaRota({distanceMeters:4321,duration:'615.2s'}),{distanceMeters:4321,durationSeconds:616});
  for(const bad of [{},{distanceMeters:0,duration:'10s'},{distanceMeters:12.5,duration:'10s'},{distanceMeters:100,duration:'0s'},{distanceMeters:100,duration:'abc'}])assert.throws(()=>normalizarMetricasDaRota(bad),e=>e?.code==='INVALID_QUOTE'&&e?.status===503);
});


test('delivery só pode ficar ativo com Google Routes configurado',()=>{
  assert.equal(deliveryConfigurationReady({pauseDelivery:true},''),true);
  assert.equal(deliveryConfigurationReady({pauseDelivery:false},''),false);
  assert.equal(deliveryConfigurationReady({pauseDelivery:false},'chave-configurada'),true);
});


test('heartbeat não permite falsificar tipo de dispositivo por papel',()=>{
  for(const [papel,tipo] of Object.entries({MANAGER:'PDV',CASHIER:'PDV',KITCHEN:'KITCHEN',PIZZAIOLO:'PIZZAIOLO',EXPEDITION:'EXPEDITION',WAITER:'WAITER',DELIVERY:'DELIVERY',COURIER:'COURIER'}))assert.equal(validarAparelhoDoPapel(papel,tipo),tipo);
  assert.throws(()=>validarAparelhoDoPapel('WAITER','KITCHEN'),e=>e?.code==='INVALID_INPUT'&&e?.status===400);
  assert.throws(()=>validarAparelhoDoPapel('COURIER','PDV'),e=>e?.code==='INVALID_INPUT'&&e?.status===400);
});


test('limite monetário central rejeita valor acima do motor de preço',()=>{
  assert.equal(validarCentavos(10_000_000),10_000_000);
  assert.throws(()=>validarCentavos(10_000_001),e=>e?.code==='INVALID_INPUT');
});

test('enum administrativo rejeita kind/station desconhecidos',()=>{
  assert.equal(oneOf('SWEET',['SAVORY','SWEET']),'SWEET');
  assert.equal(oneOf('CASHIER',['KITCHEN','PIZZAIOLO','CASHIER']),'CASHIER');
  for(const bad of ['sweet','DRINK','',null,undefined])assert.throws(()=>oneOf(bad,['SAVORY','SWEET']),e=>e?.code==='INVALID_INPUT');
});

test('X-Request-Id só aceita formato seguro e limitado',()=>{
  assert.equal(normalizarIdDaRequisicao('abc-DEF_123:trace.9','fallback'),'abc-DEF_123:trace.9');
  for(const bad of [' bad','bad value','x\nInjected: 1','ábc','x'.repeat(81),''])assert.equal(normalizarIdDaRequisicao(bad,'fallback'),'fallback');
});

test('até quatro sabores e fatias validadas',()=>{
  const input=normalizarItemDoPedido({flavorIds:[1,2,3,4],sliceCounts:[2,2,2,2],sizeCode:'G'});
  assert.deepEqual(input.sliceCounts,[2,2,2,2]);
  assert.throws(()=>normalizarItemDoPedido({flavorIds:[1,2,3],sizeCode:'G'}));
  assert.throws(()=>normalizarItemDoPedido({flavorIds:[1,2],sliceCounts:[4,-4],sizeCode:'G'}));
  assert.throws(()=>normalizarItemDoPedido({flavorIds:[1,2,3,4,5],sliceCounts:[1,1,1,1,4],sizeCode:'G'}));
  assert.doesNotThrow(()=>validarDivisaoDeSabores([{half_half_enabled:1},{half_half_enabled:1},{half_half_enabled:1}]));
  assert.throws(()=>validarDivisaoDeSabores([{half_half_enabled:1},{half_half_enabled:0},{half_half_enabled:1}]));
});
test('preço considera o sabor com maior preço final por tamanho, não soma máximos isolados',()=>{
  const sabores=[{id:1,kind:'SAVORY',basePriceCents:7000},{id:2,kind:'SAVORY',basePriceCents:5000},{id:3,kind:'SAVORY',basePriceCents:6000}];
  const sizesByFlavor={'1':{G:{extraCents:0,available:true}},'2':{G:{extraCents:1500,available:true}},'3':{G:{extraCents:200,available:true}}};
  const resultado=calcularPrecoDaPizza({flavors: sabores,sizeCode:'G',sizesByFlavor,crustCents:800});
  assert.deepEqual(resultado,{unitCents:7800,totalCents:7800});
});
