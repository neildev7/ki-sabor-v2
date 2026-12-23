import fs from 'node:fs';
import caminho from 'node:path';
import {fileURLToPath} from 'node:url';
const raiz=fileURLToPath(new URL('../../',import.meta.url));
const banned=[/\baxios\b/i,/\brecharts\b/i,/\blocalStorage\b/i,/PAYMENT_PROVIDER\s*=\s*mock/i,/FISCAL_HOMOLOGATED/i];
const erros=[];
function falhar(mensagem){console.error(mensagem);process.exit(1)}
function walk(diretorio){for(const d of fs.readdirSync(diretorio,{withFileTypes:true})){if(['node_modules','.git','dist'].includes(d.name))continue;const p=caminho.join(diretorio,d.name);if(d.isDirectory())walk(p);else if(/\.(js|jsx|ya?ml|md|html|css)$/.test(d.name)){if(p.endsWith('check-source.js'))continue;const t=fs.readFileSync(p,'utf8');for(const re of banned)if(re.test(t))erros.push(`${p}: banned ${re}`);}}}
walk(raiz);
for(const segredo of ['.env','.npmrc'])for(const base of ['backend','frontend','ops','.']){const p=caminho.join(raiz,base,segredo);const generatedLocalOpsEnv=base==='ops'&&segredo==='.env'&&fs.existsSync(p)&&fs.readFileSync(p,'utf8').startsWith('# Gerado automaticamente para desenvolvimento local.');if(fs.existsSync(p)&&!p.endsWith('.env.example')&&!generatedLocalOpsEnv)erros.push(`${p}: arquivo secreto não pode entrar no pacote`);}
if(erros.length){console.error(erros.join('\n'));process.exit(1)}

const ler=(p)=>fs.readFileSync(caminho.join(raiz,p),'utf8');
const servidor=ler('backend/server.js'),admin=ler('backend/src/routes/admin.js'),auth=ler('backend/src/routes/auth.js'),pedidos=ler('backend/src/services/orders.js'),http=ler('backend/src/middleware/http.js'),entrega=ler('backend/src/routes/delivery.js'),settlement=ler('backend/src/services/courierSettlement.js'),manutencao=ler('backend/scripts/maintenance.js'),migrate=ler('backend/scripts/migrate.js'),kds=ler('backend/src/routes/kds.js'),prontidao=ler('backend/src/services/readiness.js'),seed=ler('backend/scripts/seed.js'),caddy=ler('ops/Caddyfile.common');

if(!/express\.json\(\{limit:'512kb'\}\)/.test(servidor))falhar('Limite JSON global de 512kb ausente');
const requestContextAt=servidor.indexOf('app.use(contextoDaRequisicao,limiteGlobalDeRequisicoes)'),originAt=servidor.indexOf('app.use(validarMesmaOrigem(ambiente.appOrigin))'),jsonAt=servidor.indexOf("app.use(express.json({limit:'512kb'}))");
if(requestContextAt<0||originAt<0||jsonAt<0||!(requestContextAt<originAt&&originAt<jsonAt))falhar('Request-id/rate-limit/Origin precisam executar antes do parser JSON');
if(!servidor.includes("app.use('/api',(requisicao,resposta)=>resposta.status(404).json"))falhar('API precisa responder 404 JSON');
if(!/express\.raw\(\{type:\['image\/jpeg','image\/png','image\/webp'\],limit:'5mb'\}\)/.test(admin))falhar('Upload de imagem precisa de raw parser e 5mb');
if(!/request_body\s*\{\s*max_size\s+5MB\s*\}/m.test(caddy))falhar('Caddy precisa limitar body a 5MB');
if(!caddy.includes('frame-src https://www.openstreetmap.org'))falhar('CSP precisa autorizar somente o mapa OpenStreetMap usado no rastreio');

if(!auth.includes('DUMMY_PIN_HASH')||!auth.includes("u?.pin_hash||DUMMY_PIN_HASH"))falhar('Login precisa executar scrypt também para código inexistente');
if(!auth.includes('loginIpLimiter.hit(requisicao.ip)')||!auth.includes('loginIdentityLimiter.hit('))falhar('Login precisa de rate limit por IP e identidade');
if(!pedidos.includes("storeResponse:({trackingToken: tokenRastreio,...safe})=>safe"))falhar('Tracking token não pode ficar em texto na idempotência');
if(!pedidos.includes('decifrarJson(linha.tracking_cipher,chaveDosDados,chaveAnteriorDosDados)'))falhar('Retry precisa aceitar chave AES anterior');
if(!pedidos.includes("scope:'ASSISTED_ORDER_CREATE'")||!pedidos.includes("scope:'COUNTER_ORDER_CREATE'"))falhar('Pedidos internos precisam de idempotência backend');
if(!pedidos.includes('validarDivisaoDeSabores(linhas)'))falhar('Backend precisa validar meio a meio');
if(!pedidos.includes('crust_options')||!pedidos.includes('crustCents:borda?.priceCents||0'))falhar('Preço de borda precisa ser validado no backend');

for(const acao of ['DELIVERY_BATCH_ASSIGNED','DELIVERY_ROUTE_STARTED','DELIVERY_DELIVERED'])if(!entrega.includes(acao))falhar(`Auditoria delivery ausente: ${acao}`);
if(!settlement.includes('DELIVERY_SETTLED'))falhar('Acerto de motoboy precisa gerar auditoria');
if(!manutencao.includes('tracking_hash=NULL')||!manutencao.includes('tracking_cipher=NULL'))falhar('Maintenance precisa apagar tracking/PII conforme retenção');
if(!http.includes('function normalizarIdDaRequisicao')||!http.includes('/^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/'))falhar('X-Request-Id precisa ser sanitizado');
if(!admin.includes("oneOf(b.kind,['SAVORY','SWEET'])")||!admin.includes("oneOf(b.station,['KITCHEN','PIZZAIOLO','CASHIER'])"))falhar('Admin precisa validar enums');
for(const rota of ['kds.js','pdv.js','admin.js','delivery.js'])if(!ler(`backend/src/routes/${rota}`).includes('parametrosNumericos(r);'))falhar(`${rota} precisa validar params numéricos`);
for(const obrigatorio of ['Migração desconhecida no banco','É necessária recuperação manual','checksum divergente','const [registradas]=await c.query'])if(!migrate.includes(obrigatorio))falhar(`Migrator sem preflight: ${obrigatorio}`);
if(migrate.indexOf('const [registradas]=await c.query')>migrate.indexOf("INSERT INTO schema_migrations(name,checksum,state)"))falhar('Migrator deve fazer preflight antes do DDL');
if(/UPDATE\s+fiscal_queue\s+SET\s+status\s*=\s*['"]AUTHORIZED['"]/i.test([ler('backend/src/routes/pdv.js'),ler('backend/src/routes/admin.js'),pedidos].join('\n')))falhar('Autorização fiscal manual proibida');
if(!prontidao.includes("bloqueio('delivery-provider-config','Delivery ativo sem GOOGLE_ROUTES_API_KEY')"))falhar('Delivery precisa ser fail-closed sem Google Routes');

const backendLock=JSON.parse(ler('backend/package-lock.json'));const mysql=backendLock.packages?.['node_modules/mysql2']?.version||'';const mm=mysql.match(/^(\d+)\.(\d+)\.(\d+)/);if(!mm)falhar('mysql2 ausente do lock');const [,ma,mi,pa]=mm.map(Number);if(ma<3||(ma===3&&mi<23)||(ma===3&&mi===23&&pa<1))falhar(`mysql2 ${mysql} abaixo de 3.23.1`);
const frontendLock=JSON.parse(ler('frontend/package-lock.json'));const vite=frontendLock.packages?.['node_modules/vite']?.version||'';const vm=vite.match(/^(\d+)\.(\d+)\.(\d+)/);if(!vm)falhar('Vite ausente do lock');const [,vma,vmi,vpa]=vm.map(Number);if(vma===8&&vmi===0&&vpa<=15)falhar(`Vite ${vite} bloqueado; use 8.0.16+`);

for(const obrigatorio of ['pauseQr:true','pauseDelivery:true','pausePickup:true'])if(!seed.includes(obrigatorio))falhar(`Seed fail-closed ausente: ${obrigatorio}`);
const pizzaCount=(seed.match(/\['[^']+','Pizzas (?:salgadas|doces)'/g)||[]).length;if(pizzaCount!==78)falhar(`Seed deve conter 78 pizzas das fotos; encontrado ${pizzaCount}`);
for(const obrigatorio of ["['Calabresa','Pizzas salgadas'","['Portuguesa','Pizzas salgadas'","['Escondidinho de Costela','Pizzas salgadas'","['Banoffe','Pizzas doces'","['Chocolate com Morango','Pizzas doces'"])if(!seed.includes(obrigatorio))falhar(`Cardápio fotografado ausente no seed: ${obrigatorio}`);
for(const borda of ["['Mussarela',1200","['Cheddar',1200","['Requeijão cremoso',1200","['Chocolate ao Leite',2000","['Chocolate Branco',2000"])if(!seed.includes(borda))falhar(`Borda fotografada ausente no seed: ${borda}`);
if(!seed.includes("process.env.SYNC_PHOTO_MENU")||!seed.includes("UPDATE products SET category=?")||!seed.includes("category LIKE 'Pizzas%'"))falhar('Seed local precisa sincronizar o cardápio fotografado quando SYNC_PHOTO_MENU=1');
for(const prep of ["['Costela','Pizzas salgadas'","['Pizza de Batata Frita','Pizzas salgadas'","['Escondidinho de Costela','Pizzas salgadas'"]) { const linha=seed.split('\n').find(x=>x.includes(prep)); if(!linha||!linha.includes("'PIZZAIOLO',1,1]"))falhar(`Fluxo Cozinha→Pizzaiolo ausente para ${prep}`); }

const app=ler('frontend/src/App.jsx'),inicio=ler('frontend/src/pages/Home/index.jsx'),menu=ler('frontend/src/pages/Cardapio/index.jsx'),consultation=ler('frontend/src/pages/Cardapio/MenuConsultation.jsx'),resumo=ler('frontend/src/pages/ResumoPedido/index.jsx'),status=ler('frontend/src/pages/Status/index.jsx'),cozinha=ler('frontend/src/pages/Cozinha/index.jsx'),login=ler('frontend/src/pages/Login/index.jsx'),manager=ler('frontend/src/pages/Gerencia/index.jsx'),rastreio=ler('frontend/src/pages/RastreioMotoboy/index.jsx'),api=ler('frontend/src/services/api.js'),globalCss=ler('frontend/src/index.css');
for(const rota of ['/cardapio','/cozinha','/pizzaiolos','/caixa','/dashboard','/gerencia','/motoboy','/rastreio-motoboy'])if(!app.includes(rota))falhar(`Rota visual obrigatória ausente: ${rota}`);
if(!inicio.includes("api.post('/public/table/session'")||inicio.includes('/table/session/local')||ler('backend/src/routes/public.js').includes('/table/session/local')||!ler('backend/src/services/tableAdmission.js').includes('needsPresence:true'))falhar('Mesa exige QR e liberação presencial, inclusive na demonstração');
const configurator=ler('frontend/src/components/PizzaConfigurator.jsx');
if(!menu.includes("api.get('/public/menu'")||!menu.includes('<ConfiguradorDePizza')||!configurator.includes('p.station===produto.station')||!configurator.includes('menu.crusts.map')||!configurator.includes('sliceCounts:portions.slice()'))falhar('Cardápio precisa usar menu backend, 4 sabores compatíveis, bordas e fatias');
if(!menu.includes('tableOrderEnabled===true')||!consultation.includes("api.post('/public/call'")||!pedidos.includes('operacao.tableOrderEnabled!==true'))falhar('Cardápio de mesa precisa consultar e chamar a equipe quando pedido direto estiver desativado');
if(!resumo.includes("api.post('/public/orders'")||!resumo.includes("'Idempotency-Key'")||!resumo.includes('crustId: item.crustId'))falhar('Resumo precisa criar pedido idempotente e enviar borda por id');
if(!status.includes("api.post('/public/track'"))falhar('Tracking público deve usar POST e segredo fora da URL');
if(!cozinha.includes('`/staff/kds/${estacao}`')||!cozinha.includes("'start'")||!cozinha.includes("'complete'"))falhar('KDS precisa estar ligado ao backend');
if(!login.includes("api.post('/auth/login'")||!login.includes("api.get('/auth/session'"))falhar('Login precisa usar sessão backend');
if(!manager.includes("api.get('/staff/admin/operation'")||!manager.includes("api.post('/staff/delivery/batch'"))falhar('Gerência precisa controlar operação e despacho');
if(!rastreio.includes('navigator.geolocation.watchPosition')||!rastreio.includes("api.post('/staff/delivery/location'")||!rastreio.includes('openstreetmap.org/export/embed.html'))falhar('Tela do motoboy precisa usar mapa real e enviar localização ao backend');
if(!api.includes("credentials: 'same-origin'")||!api.includes("cabecalhos['X-CSRF-Token']"))falhar('Cliente HTTP precisa manter cookie de sessão e CSRF');
if(/max-width\s*:\s*480px/.test(globalCss)||/box-shadow\s*:\s*0\s+0\s+20px/.test(globalCss))falhar('Frontend não pode voltar ao molde de celular flutuante');

console.log('Auditoria do código aprovada');
