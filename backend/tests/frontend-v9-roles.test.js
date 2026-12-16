import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');

test('painéis da equipe são independentes e dashboard exclusivo de gerente',()=>{
 const app=read('frontend/src/App.jsx'),shell=read('frontend/src/components/AdminShell.jsx');
 assert.match(app, /path="\/cozinha" element=\{[\s\S]*?roles=\{\['KITCHEN'\]\}/);
 assert.match(app, /path="\/pizzaiolos" element=\{[\s\S]*?roles=\{\['PIZZAIOLO'\]\}/);
 assert.match(app, /path="\/bar" element=\{[\s\S]*?roles=\{\['BAR'\]\}/);
 assert.match(app, /path="\/garcom" element=\{[\s\S]*?roles=\{\['WAITER'\]\}/);
 assert.match(app, /path="\/expedicao" element=\{[\s\S]*?roles=\{\['EXPEDITION'\]\}/);
 assert.match(app, /path="\/caixa" element=\{[\s\S]*?roles=\{\['CASHIER'\]\}/);
 assert.match(app, /path="\/dashboard" element=\{[\s\S]*?roles=\{\['MANAGER'\]\}/);
 assert.match(app, /<StationShell user=\{state.user\}>/);
 assert.doesNotMatch(shell, /path:'\/cozinha'/);
 assert.doesNotMatch(shell, /path:'\/pizzaiolos'/);
 assert.match(read('backend/src/routes/kds.js'), /!canRunStation\(req\.user\.role,station\)/);
 assert.match(read('database/migrations/012_v1_bar_station.sql'), /ALTER TABLE device_heartbeats[\s\S]*?'BAR'/);
 assert.match(read('frontend/src/pages/Garcom/index.jsx'), /\/auth\/logout/);
 assert.match(read('frontend/src/pages/Expedicao/index.jsx'), /\/auth\/logout/);
});

test('pedido direto na mesa é opcional; consulta chama a equipe e mantém configurador validado',()=>{
 const configurator=read('frontend/src/components/PizzaConfigurator.jsx');
 assert.match(configurator,/\[1,2,3,4\]\.map/);
 assert.match(configurator,/sliceCounts:portions\.slice\(\)/);
 assert.match(configurator,/priceForFlavors/);
 assert.match(configurator,/pc-sticky-total/);
 assert.match(configurator,/crustId:crust\?\.id/);
 assert.match(read('frontend/src/pages/NovoPedido/index.jsx'), /<PizzaConfigurator/);
 assert.match(read('frontend/src/pages/Cardapio/index.jsx'), /<PizzaConfigurator/);
 assert.match(read('frontend/src/pages/Cardapio/index.jsx'), /tableOrderEnabled===true/);
 assert.match(read('frontend/src/pages/Cardapio/MenuConsultation.jsx'), /api\.post\('\/public\/call'/);
 assert.match(read('backend/src/services/orders.js'),/op\.tableOrderEnabled!==true/);
 assert.match(read('backend/src/services/orders.js'),/f\.sliceCount/);
 assert.match(read('database/migrations/010_flavor_portions.sql'),/slices_count/);
});

test('QR separa atendimento humano do pedido direto e controla a entrega por item',()=>{
 const app=read('frontend/src/App.jsx'),entry=read('frontend/src/pages/AtendimentoMesa/index.jsx'),configurator=read('frontend/src/components/PizzaConfigurator.jsx'),summary=read('frontend/src/pages/ResumoPedido/index.jsx'),orders=read('backend/src/services/orders.js'),pdv=read('backend/src/routes/pdv.js'),kds=read('backend/src/routes/kds.js');
 assert.match(app,/path="\/atendimento-mesa"/);
 assert.match(entry,/modo=garcom/);
 assert.match(entry,/modo=celular/);
 assert.match(entry,/tableOrderEnabled===true/);
 assert.match(configurator,/serviceTiming/);
 assert.match(configurator,/Levar agora/);
 assert.match(configurator,/Junto com a pizza/);
 assert.match(summary,/serviceTiming: item\.serviceTiming/);
 assert.match(orders,/serviceTiming==='NOW'/);
 assert.match(orders,/row\.station!=='BAR'/);
 assert.match(orders,/confirmServiceItemDelivery/);
 assert.match(pdv,/r\.get\('\/deliveries'/);
 assert.match(pdv,/delivery-item\/:id\/deliver/);
 assert.match(pdv,/itemsByOrder/);
 assert.match(pdv,/qr_orders/);
 assert.match(kds,/service_status='WAITING'/);
 assert.match(read('database/migrations/013_table_service_delivery.sql'),/service_timing/);
 assert.match(read('frontend/src/components/DeliveryBoard.jsx'),/Confirmar entrega/);
 assert.match(read('frontend/src/pages/Caixa/index.jsx'),/Novo pedido pelo QR/);
 assert.match(read('frontend/src/pages/Garcom/index.jsx'),/Novo pedido pelo QR/);
});

test('quantidade de fatias configurável pela gerência e acesso ao KDS restrito à estação',()=>{
 const gerencia=read('frontend/src/pages/Gerencia/index.jsx');
 const admin=read('backend/src/routes/admin.js');
 const kds=read('backend/src/routes/kds.js');
 assert.match(gerencia,/Tamanhos e divisão de fatias/);
 assert.match(gerencia,/\/staff\/admin\/sizes/);
 assert.match(admin,/slices_count=VALUES\(slices_count\)/);
 assert.match(kds,/r\.get\('\/kds\/:station',roles\('MANAGER','KITCHEN','PIZZAIOLO','BAR','CASHIER'\)/);
});

test('base PWA tem manifesto e ícones locais, sem declarar sincronização offline',()=>{
 const manifest=JSON.parse(read('frontend/public/manifest.webmanifest'));
 assert.equal(manifest.display,'standalone');
 assert.equal(manifest.lang,'pt-BR');
 assert.ok(manifest.icons.some(i=>i.sizes==='192x192'));
 assert.ok(manifest.icons.some(i=>i.sizes==='512x512'));
 assert.match(read('frontend/index.html'),/rel="manifest"/);
});
