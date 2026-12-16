import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
const banned=[/\baxios\b/i,/\brecharts\b/i,/\blocalStorage\b/i,/PAYMENT_PROVIDER\s*=\s*mock/i,/FISCAL_HOMOLOGATED/i];
const errors=[];
function fail(msg){console.error(msg);process.exit(1)}
function walk(dir){for(const d of fs.readdirSync(dir,{withFileTypes:true})){if(['node_modules','.git','dist'].includes(d.name))continue;const p=path.join(dir,d.name);if(d.isDirectory())walk(p);else if(/\.(js|jsx|ya?ml|md|html|css)$/.test(d.name)){if(p.endsWith('check-source.js'))continue;const t=fs.readFileSync(p,'utf8');for(const re of banned)if(re.test(t))errors.push(`${p}: banned ${re}`);}}}
walk(root);
for(const secret of ['.env','.npmrc'])for(const base of ['backend','frontend','ops','.']){const p=path.join(root,base,secret);const generatedLocalOpsEnv=base==='ops'&&secret==='.env'&&fs.existsSync(p)&&fs.readFileSync(p,'utf8').startsWith('# Gerado automaticamente para desenvolvimento local.');if(fs.existsSync(p)&&!p.endsWith('.env.example')&&!generatedLocalOpsEnv)errors.push(`${p}: arquivo secreto não pode entrar no pacote`);}
if(errors.length){console.error(errors.join('\n'));process.exit(1)}

const read=(p)=>fs.readFileSync(path.join(root,p),'utf8');
const server=read('backend/server.js'),admin=read('backend/src/routes/admin.js'),auth=read('backend/src/routes/auth.js'),orders=read('backend/src/services/orders.js'),http=read('backend/src/middleware/http.js'),delivery=read('backend/src/routes/delivery.js'),settlement=read('backend/src/services/courierSettlement.js'),maintenance=read('backend/scripts/maintenance.js'),migrate=read('backend/scripts/migrate.js'),kds=read('backend/src/routes/kds.js'),readiness=read('backend/src/services/readiness.js'),seed=read('backend/scripts/seed.js'),caddy=read('ops/Caddyfile.common');

if(!/express\.json\(\{limit:'512kb'\}\)/.test(server))fail('Limite JSON global de 512kb ausente');
const requestContextAt=server.indexOf('app.use(requestContext,globalRateLimit)'),originAt=server.indexOf('app.use(sameOrigin(env.appOrigin))'),jsonAt=server.indexOf("app.use(express.json({limit:'512kb'}))");
if(requestContextAt<0||originAt<0||jsonAt<0||!(requestContextAt<originAt&&originAt<jsonAt))fail('Request-id/rate-limit/Origin precisam executar antes do parser JSON');
if(!server.includes("app.use('/api',(req,res)=>res.status(404).json"))fail('API precisa responder 404 JSON');
if(!/express\.raw\(\{type:\['image\/jpeg','image\/png','image\/webp'\],limit:'5mb'\}\)/.test(admin))fail('Upload de imagem precisa de raw parser e 5mb');
if(!/request_body\s*\{\s*max_size\s+5MB\s*\}/m.test(caddy))fail('Caddy precisa limitar body a 5MB');
if(!caddy.includes('frame-src https://www.openstreetmap.org'))fail('CSP precisa autorizar somente o mapa OpenStreetMap usado no rastreio');

if(!auth.includes('DUMMY_PIN_HASH')||!auth.includes("u?.pin_hash||DUMMY_PIN_HASH"))fail('Login precisa executar scrypt também para código inexistente');
if(!auth.includes('loginIpLimiter.hit(req.ip)')||!auth.includes('loginIdentityLimiter.hit('))fail('Login precisa de rate limit por IP e identidade');
if(!orders.includes("storeResponse:({trackingToken,...safe})=>safe"))fail('Tracking token não pode ficar em texto na idempotência');
if(!orders.includes('decryptJson(row.tracking_cipher,dataKey,previousDataKey)'))fail('Retry precisa aceitar chave AES anterior');
if(!orders.includes("scope:'ASSISTED_ORDER_CREATE'")||!orders.includes("scope:'COUNTER_ORDER_CREATE'"))fail('Pedidos internos precisam de idempotência backend');
if(!orders.includes('assertHalfHalfEnabled(rows)'))fail('Backend precisa validar meio a meio');
if(!orders.includes('crust_options')||!orders.includes('crustCents:crust?.priceCents||0'))fail('Preço de borda precisa ser validado no backend');

for(const action of ['DELIVERY_BATCH_ASSIGNED','DELIVERY_ROUTE_STARTED','DELIVERY_DELIVERED'])if(!delivery.includes(action))fail(`Auditoria delivery ausente: ${action}`);
if(!settlement.includes('DELIVERY_SETTLED'))fail('Acerto de motoboy precisa gerar auditoria');
if(!maintenance.includes('tracking_hash=NULL')||!maintenance.includes('tracking_cipher=NULL'))fail('Maintenance precisa apagar tracking/PII conforme retenção');
if(!http.includes('export function normalizeRequestId')||!http.includes('/^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/'))fail('X-Request-Id precisa ser sanitizado');
if(!admin.includes("oneOf(b.kind,['SAVORY','SWEET'])")||!admin.includes("oneOf(b.station,['KITCHEN','PIZZAIOLO','BAR'])"))fail('Admin precisa validar enums');
for(const route of ['kds.js','pdv.js','admin.js','delivery.js'])if(!read(`backend/src/routes/${route}`).includes('numericParams(r);'))fail(`${route} precisa validar params numéricos`);
for(const required of ['Unknown migration in database','manual recovery required','checksum mismatch','const [registered]=await c.query'])if(!migrate.includes(required))fail(`Migrator sem preflight: ${required}`);
if(migrate.indexOf('const [registered]=await c.query')>migrate.indexOf("INSERT INTO schema_migrations(name,checksum,state)"))fail('Migrator deve fazer preflight antes do DDL');
if(/UPDATE\s+fiscal_queue\s+SET\s+status\s*=\s*['"]AUTHORIZED['"]/i.test([read('backend/src/routes/pdv.js'),read('backend/src/routes/admin.js'),orders].join('\n')))fail('Autorização fiscal manual proibida');
if(!readiness.includes("block('delivery-provider-config','Delivery ativo sem GOOGLE_ROUTES_API_KEY')"))fail('Delivery precisa ser fail-closed sem Google Routes');

const backendLock=JSON.parse(read('backend/package-lock.json'));const mysql=backendLock.packages?.['node_modules/mysql2']?.version||'';const mm=mysql.match(/^(\d+)\.(\d+)\.(\d+)/);if(!mm)fail('mysql2 ausente do lock');const [,ma,mi,pa]=mm.map(Number);if(ma<3||(ma===3&&mi<23)||(ma===3&&mi===23&&pa<1))fail(`mysql2 ${mysql} abaixo de 3.23.1`);
const frontendLock=JSON.parse(read('frontend/package-lock.json'));const vite=frontendLock.packages?.['node_modules/vite']?.version||'';const vm=vite.match(/^(\d+)\.(\d+)\.(\d+)/);if(!vm)fail('Vite ausente do lock');const [,vma,vmi,vpa]=vm.map(Number);if(vma===8&&vmi===0&&vpa<=15)fail(`Vite ${vite} bloqueado; use 8.0.16+`);

for(const required of ['pauseQr:true','pauseDelivery:true','pausePickup:true'])if(!seed.includes(required))fail(`Seed fail-closed ausente: ${required}`);
const pizzaCount=(seed.match(/\['[^']+','Pizzas (?:salgadas|doces)'/g)||[]).length;if(pizzaCount!==78)fail(`Seed deve conter 78 pizzas das fotos; encontrado ${pizzaCount}`);
for(const required of ["['Calabresa','Pizzas salgadas'","['Portuguesa','Pizzas salgadas'","['Escondidinho de Costela','Pizzas salgadas'","['Banoffe','Pizzas doces'","['Chocolate com Morango','Pizzas doces'"])if(!seed.includes(required))fail(`Cardápio fotografado ausente no seed: ${required}`);
for(const crust of ["['Mussarela',1200","['Cheddar',1200","['Requeijão cremoso',1200","['Chocolate ao Leite',2000","['Chocolate Branco',2000"])if(!seed.includes(crust))fail(`Borda fotografada ausente no seed: ${crust}`);
if(!seed.includes("process.env.SYNC_PHOTO_MENU")||!seed.includes("UPDATE products SET category=?")||!seed.includes("category LIKE 'Pizzas%'"))fail('Seed local precisa sincronizar o cardápio fotografado quando SYNC_PHOTO_MENU=1');
for(const prep of ["['Costela','Pizzas salgadas'","['Pizza de Batata Frita','Pizzas salgadas'","['Escondidinho de Costela','Pizzas salgadas'"]) { const line=seed.split('\n').find(x=>x.includes(prep)); if(!line||!line.includes("'PIZZAIOLO',1,1]"))fail(`Fluxo Cozinha→Pizzaiolo ausente para ${prep}`); }

const app=read('frontend/src/App.jsx'),home=read('frontend/src/pages/Home/index.jsx'),menu=read('frontend/src/pages/Cardapio/index.jsx'),consultation=read('frontend/src/pages/Cardapio/MenuConsultation.jsx'),summary=read('frontend/src/pages/ResumoPedido/index.jsx'),status=read('frontend/src/pages/Status/index.jsx'),kitchen=read('frontend/src/pages/Cozinha/index.jsx'),login=read('frontend/src/pages/Login/index.jsx'),manager=read('frontend/src/pages/Gerencia/index.jsx'),tracking=read('frontend/src/pages/RastreioMotoboy/index.jsx'),api=read('frontend/src/services/api.js'),globalCss=read('frontend/src/index.css');
for(const route of ['/cardapio','/cozinha','/pizzaiolos','/caixa','/dashboard','/gerencia','/motoboy','/rastreio-motoboy'])if(!app.includes(route))fail(`Rota visual obrigatória ausente: ${route}`);
if(!home.includes("api.post('/public/table/session'")||home.includes('/table/session/local')||read('backend/src/routes/public.js').includes('/table/session/local')||!read('backend/src/services/tableAdmission.js').includes('needsPresence:true'))fail('Mesa exige QR e liberação presencial, inclusive na demonstração');
const configurator=read('frontend/src/components/PizzaConfigurator.jsx');
if(!menu.includes("api.get('/public/menu'")||!menu.includes('<PizzaConfigurator')||!configurator.includes('p.station===product.station')||!configurator.includes('menu.crusts.map')||!configurator.includes('sliceCounts:portions.slice()'))fail('Cardápio precisa usar menu backend, 4 sabores compatíveis, bordas e fatias');
if(!menu.includes('tableOrderEnabled===true')||!consultation.includes("api.post('/public/call'")||!orders.includes('op.tableOrderEnabled!==true'))fail('Cardápio de mesa precisa consultar e chamar a equipe quando pedido direto estiver desativado');
if(!summary.includes("api.post('/public/orders'")||!summary.includes("'Idempotency-Key'")||!summary.includes('crustId: item.crustId'))fail('Resumo precisa criar pedido idempotente e enviar borda por id');
if(!status.includes("api.post('/public/track'"))fail('Tracking público deve usar POST e segredo fora da URL');
if(!kitchen.includes('`/staff/kds/${station}`')||!kitchen.includes("'start'")||!kitchen.includes("'complete'"))fail('KDS precisa estar ligado ao backend');
if(!login.includes("api.post('/auth/login'")||!login.includes("api.get('/auth/session'"))fail('Login precisa usar sessão backend');
if(!manager.includes("api.get('/staff/admin/operation'")||!manager.includes("api.post('/staff/delivery/batch'"))fail('Gerência precisa controlar operação e despacho');
if(!tracking.includes('navigator.geolocation.watchPosition')||!tracking.includes("api.post('/staff/delivery/location'")||!tracking.includes('openstreetmap.org/export/embed.html'))fail('Tela do motoboy precisa usar mapa real e enviar localização ao backend');
if(!api.includes("credentials: 'same-origin'")||!api.includes("headers['X-CSRF-Token']"))fail('Cliente HTTP precisa manter cookie de sessão e CSRF');
if(/max-width\s*:\s*480px/.test(globalCss)||/box-shadow\s*:\s*0\s+0\s+20px/.test(globalCss))fail('Frontend não pode voltar ao molde de celular flutuante');

console.log('Source audit OK');
