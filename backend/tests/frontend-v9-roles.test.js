import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import caminho from 'node:path';
import {fileURLToPath} from 'node:url';
const raiz=caminho.resolve(caminho.dirname(fileURLToPath(import.meta.url)),'../..');
const ler=p=>fs.readFileSync(caminho.join(raiz,p),'utf8');

test('painéis da equipe são independentes e dashboard exclusivo de gerente',()=>{
 const app=ler('frontend/src/App.jsx'),shell=ler('frontend/src/components/AdminShell.jsx');
 assert.match(app, /path="\/cozinha" element=\{[\s\S]*?roles=\{\['KITCHEN'\]\}/);
 assert.match(app, /path="\/pizzaiolos" element=\{[\s\S]*?roles=\{\['PIZZAIOLO'\]\}/);
 assert.doesNotMatch(app, /path="\/bar"/);
 assert.match(app, /path="\/garcom" element=\{[\s\S]*?roles=\{\['WAITER'\]\}/);
 assert.match(app, /path="\/expedicao" element=\{[\s\S]*?roles=\{\['EXPEDITION'\]\}/);
 assert.match(app, /path="\/caixa" element=\{[\s\S]*?roles=\{\['CASHIER'\]\}/);
 assert.match(app, /path="\/dashboard" element=\{[\s\S]*?roles=\{\['MANAGER'\]\}/);
 assert.match(app, /<EstruturaDaEstacao user=\{estado\.user\}>/);
 assert.doesNotMatch(shell, /path:'\/cozinha'/);
 assert.doesNotMatch(shell, /path:'\/pizzaiolos'/);
 assert.match(ler('backend/src/routes/kds.js'), /!podeOperarEstacao\(requisicao\.user\.role,estacao\)/);
 assert.match(ler('database/migrations/012_v1_bar_station.sql'), /ALTER TABLE device_heartbeats[\s\S]*?'BAR'/);
 assert.match(ler('frontend/src/pages/Garcom/index.jsx'), /\/auth\/logout/);
 assert.match(ler('frontend/src/pages/Expedicao/index.jsx'), /\/auth\/logout/);
});

test('pedido direto na mesa é opcional; consulta chama a equipe e mantém configurador validado',()=>{
 const configurator=ler('frontend/src/components/PizzaConfigurator.jsx');
 assert.match(configurator,/\[1,2,3,4\]\.map/);
 assert.match(configurator,/sliceCounts:portions\.slice\(\)/);
 assert.match(configurator,/priceForFlavors/);
 assert.match(configurator,/pc-sticky-total/);
 assert.match(configurator,/crustId:borda\?\.id/);
 assert.match(ler('frontend/src/pages/NovoPedido/index.jsx'), /<ConfiguradorDePizza/);
 assert.match(ler('frontend/src/pages/Cardapio/index.jsx'), /<ConfiguradorDePizza/);
 assert.match(ler('frontend/src/pages/Cardapio/index.jsx'), /tableOrderEnabled===true/);
 assert.match(ler('frontend/src/pages/Cardapio/MenuConsultation.jsx'), /api\.post\('\/public\/call'/);
 assert.match(ler('backend/src/services/orders.js'),/operacao\.tableOrderEnabled!==true/);
 assert.match(ler('backend/src/services/orders.js'),/f\.sliceCount/);
 assert.match(ler('database/migrations/010_flavor_portions.sql'),/slices_count/);
});

test('QR separa atendimento humano do pedido direto e controla a entrega por item',()=>{
 const app=ler('frontend/src/App.jsx'),entrada=ler('frontend/src/pages/AtendimentoMesa/index.jsx'),configurator=ler('frontend/src/components/PizzaConfigurator.jsx'),resumo=ler('frontend/src/pages/ResumoPedido/index.jsx'),pedidos=ler('backend/src/services/orders.js'),pdv=ler('backend/src/routes/pdv.js'),kds=ler('backend/src/routes/kds.js');
 assert.match(app,/path="\/atendimento-mesa"/);
 assert.match(entrada,/modo=garcom/);
 assert.match(entrada,/modo=celular/);
 assert.match(entrada,/tableOrderEnabled===true/);
 assert.match(configurator,/serviceTiming/);
 assert.match(configurator,/Levar agora/);
 assert.match(configurator,/Junto com a pizza/);
 assert.match(resumo,/serviceTiming: item\.serviceTiming/);
 assert.match(pedidos,/momentoDeServir==='NOW'/);
 assert.match(pedidos,/linha\.station!=='CASHIER'/);
 assert.match(pedidos,/async function liberarConferencia/);
 assert.match(pedidos,/confirmServiceItemDelivery/);
 assert.match(pdv,/r\.get\('\/deliveries'/);
 assert.match(pdv,/delivery-item\/:id\/deliver/);
 assert.match(pdv,/itemsByOrder/);
 assert.match(pdv,/qr_orders/);
 assert.match(kds,/service_status='WAITING'/);
 assert.match(ler('database/migrations/013_table_service_delivery.sql'),/service_timing/);
 assert.match(ler('frontend/src/components/DeliveryBoard.jsx'),/Confirmar entrega/);
 assert.match(ler('frontend/src/pages/Caixa/index.jsx'),/Novo pedido pelo QR/);
 assert.match(ler('frontend/src/pages/Garcom/index.jsx'),/Novo pedido pelo QR/);
});

test('quantidade de fatias configurável pela gerência e acesso ao KDS restrito à estação',()=>{
 const gerencia=ler('frontend/src/pages/Gerencia/index.jsx');
 const admin=ler('backend/src/routes/admin.js');
 const kds=ler('backend/src/routes/kds.js');
 assert.match(gerencia,/Tamanhos e divisão de fatias/);
 assert.match(gerencia,/\/staff\/admin\/sizes/);
 assert.match(admin,/slices_count=VALUES\(slices_count\)/);
 assert.match(kds,/r\.get\('\/kds\/:station',papeis\('MANAGER','KITCHEN','PIZZAIOLO','CASHIER'\)/);
 assert.match(kds,/MAX\(p\.station='PIZZAIOLO'\) is_pizza/);
 assert.doesNotMatch(ler('frontend/src/pages/Expedicao/index.jsx'),/toggleItem|checkbox/);
});

test('base PWA tem manifesto e ícones locais, sem declarar sincronização offline',()=>{
 const manifesto=JSON.parse(ler('frontend/public/manifest.webmanifest'));
 assert.equal(manifesto.display,'standalone');
 assert.equal(manifesto.lang,'pt-BR');
 assert.ok(manifesto.icons.some(i=>i.sizes==='192x192'));
 assert.ok(manifesto.icons.some(i=>i.sizes==='512x512'));
 assert.match(ler('frontend/index.html'),/rel="manifest"/);
});
