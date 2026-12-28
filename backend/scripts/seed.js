import 'dotenv/config';import { pool as conexoes } from '../src/db/pool.js';import { randomToken as gerarTokenAleatorio,sha256,encryptJson as cifrarJson,hashPin as gerarHashDoPin } from '../src/core/security.js';import { loadEnv as carregarAmbiente } from '../src/config/env.js';const ambiente=carregarAmbiente();const demoOperationReady=String(process.env.DEMO_OPERATION_READY||'').trim()==='1';
const menuOnly=process.argv.includes('--menu-only');
if(!menuOnly){
for(const n of [...Array.from({length:15},(_,i)=>i+1),...Array.from({length:25},(_,i)=>i+20)]){const salao=n<=15?'LOWER':'UPPER';const [[linha]]=await conexoes.execute(`SELECT id,qr_token_hash FROM tables WHERE number=?`,[n]);if(!linha){const token=gerarTokenAleatorio(32);await conexoes.execute(`INSERT INTO tables(number,floor,qr_token_hash,qr_token_cipher) VALUES(?,?,?,?)`,[n,salao,sha256(token),cifrarJson({token},ambiente.dataKey)]);} }
// A migração 017 cadastra os tamanhos de pizza e preserva os preços do cardápio.
const safeOperation={pauseQr:true,pauseDelivery:true,pausePickup:true,tableOrderEnabled:false,notice:'',deliveryRadiusKm:8,deliveryBaseCents:500,deliveryPerKmCents:150,quoteMinutes:15,retentionDays:90};
const localDemoOperation={...safeOperation,pauseQr:false,pausePickup:false,pauseDelivery:!ambiente.deployDomain.endsWith('.test'),tableOrderEnabled:true,notice:'Demonstração local: pedido pelo celular habilitado.'};
if(demoOperationReady){
 await conexoes.execute(`INSERT INTO settings(setting_key,value_json) VALUES('operation',?) ON DUPLICATE KEY UPDATE value_json=VALUES(value_json)`,[JSON.stringify(localDemoOperation)]);
 for(const canal of ['PICKUP','DELIVERY']){
   const [[existente]]=await conexoes.execute('SELECT id FROM operation_schedule WHERE channel=? LIMIT 1',[canal]);
   if(!existente)for(let dia=0;dia<7;dia++)await conexoes.execute("INSERT INTO operation_schedule(channel,day_of_week,open_time,close_time,active) VALUES(?,?,'00:00','23:59',1),(?,?,'23:59','00:01',1)",[canal,dia,canal,dia]);
 }
 await conexoes.execute(`DELETE FROM operation_schedule WHERE channel='QR'`);
 for(let dia=0;dia<7;dia++){await conexoes.execute(`INSERT INTO operation_schedule(channel,day_of_week,open_time,close_time,active) VALUES('QR',?,?,?,1)`,[dia,'00:00','23:59']);await conexoes.execute(`INSERT INTO operation_schedule(channel,day_of_week,open_time,close_time,active) VALUES('QR',?,?,?,1)`,[dia,'23:59','00:01']);}
}else await conexoes.execute(`INSERT INTO settings(setting_key,value_json) VALUES('operation',?) ON DUPLICATE KEY UPDATE setting_key=setting_key`,[JSON.stringify(safeOperation)]);
}
const padroes=[
 ['À Moda do Garçom','Pizzas salgadas','Mussarela, presunto, calabresa, alho e cebola',5200,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Portuguesa','Pizzas salgadas','Presunto, ervilha, ovos, mussarela, cebola e palmito',5200,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Lombinho','Pizzas salgadas','Lombo canadense, mussarela e cebola',5200,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Tradicional','Pizzas salgadas','Mussarela e presunto',4800,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Bacon','Pizzas salgadas','Mussarela e bacon',5200,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Marguerita','Pizzas salgadas','Mussarela, manjericão e parmesão',5200,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Pizzaiolo','Pizzas salgadas','Mussarela, presunto e bacon',5200,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Bailarina','Pizzas salgadas','Mussarela, requeijão cremoso e salame',6000,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Peperone','Pizzas salgadas','Mussarela e peperone',5700,'SAVORY',1,'PIZZAIOLO',0,1],
 ['À Moda','Pizzas salgadas','Lombo, palmito, ovos, parmesão, pimentão, requeijão cremoso e cebola',6000,'SAVORY',1,'PIZZAIOLO',0,1],
 ['À Moda do Chefe','Pizzas salgadas','Frango, palmito e requeijão cremoso',6000,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Lombo com Catupiry','Pizzas salgadas','Lombo canadense, requeijão cremoso e cebola',6000,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Champignon','Pizzas salgadas','Mussarela e champignon',5200,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Oliveira','Pizzas salgadas','Calabresa, bacon, mussarela e requeijão cremoso',6000,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Toscana','Pizzas salgadas','Calabresa picada, pimentão e mussarela',5200,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Chantupireza','Pizzas salgadas','Champignon, calabresa moída e requeijão cremoso',5600,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Silvio','Pizzas salgadas','Champignon, mussarela e requeijão cremoso',5400,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Costela','Pizzas salgadas','Mussarela e costela desfiada temperada com tomate e cebola',6200,'SAVORY',1,'PIZZAIOLO',1,1],
 ['Pizza de Batata Frita','Pizzas salgadas','Mussarela, batata frita, requeijão cremoso, bacon e cheddar',6400,'SAVORY',1,'PIZZAIOLO',1,1],
 ['Chiquinho','Pizzas salgadas','Calabresa, mussarela e alho',5200,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Calabresa','Pizzas salgadas','Mussarela, calabresa e cebola',4800,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Gostosona','Pizzas salgadas','Mussarela, calabresa, presunto, requeijão cremoso e parmesão',6000,'SAVORY',1,'PIZZAIOLO',0,1],
 ['À Moda do Alex','Pizzas salgadas','Frango, requeijão cremoso, mussarela, presunto e calabresa',6000,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Strogonof de Frango','Pizzas salgadas','Strogonof de frango com batata palha',5700,'SAVORY',1,'PIZZAIOLO',1,1],
 ['Carne Seca','Pizzas salgadas','Carne seca, mussarela e cebola',6200,'SAVORY',1,'PIZZAIOLO',1,1],
 ['Lorenense','Pizzas salgadas','Peito de peru, ovos, ervilha, champignon, mussarela, cebola e palmito',5400,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Ki-Sabor','Pizzas salgadas','Carne moída temperada, ovos e requeijão cremoso',5600,'SAVORY',1,'PIZZAIOLO',0,1],
 ['À Moda da Família','Pizzas salgadas','Mussarela, presunto, milho e requeijão cremoso',5600,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Frango com Catupiry','Pizzas salgadas','Peito de frango desfiado e requeijão cremoso',5400,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Frango com Mussarela','Pizzas salgadas','Frango e mussarela',5700,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Caipira','Pizzas salgadas','Peito de frango desfiado, milho e requeijão cremoso',5600,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Di Tio','Pizzas salgadas','Peito de frango desfiado',4800,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Peito de Peru','Pizzas salgadas','Mussarela, requeijão cremoso e peito de peru',6000,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Frangale','Pizzas salgadas','Frango, mussarela, milho e requeijão cremoso',6000,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Brasileira','Pizzas salgadas','Presunto, ervilha, tomate, cebola e mussarela',5200,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Baiana','Pizzas salgadas','Calabresa moída, ovos, pimentão e cebola',5200,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Cearense','Pizzas salgadas','Mussarela, ovos, champignon e tomate',5400,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Filezão','Pizzas salgadas','Filé de frango, presunto, bacon, mussarela e requeijão cremoso',6000,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Americana','Pizzas salgadas','Frango, requeijão cremoso e bacon',6000,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Chilena','Pizzas salgadas','Calabresa coberta com mussarela',5200,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Veneza','Pizzas salgadas','Calabresa, bacon, pimentão e requeijão cremoso',5600,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Siciliana','Pizzas salgadas','Mussarela, bacon e champignon',5400,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Portuguesa Especial','Pizzas salgadas','Presunto, ovos, ervilha, palmito, cebola e requeijão cremoso',6000,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Napolitana','Pizzas salgadas','Mussarela, tomate, parmesão e alho crocante',5700,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Romanesca','Pizzas salgadas','Presunto, champignon e mussarela',5400,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Di Victor','Pizzas salgadas','Calabresa frita e mussarela',5200,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Lisboa','Pizzas salgadas','Calabresa, mussarela, cebola e bacon',5400,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Du Porto','Pizzas salgadas','Mussarela, presunto, cebola, ervilha, palmito e bacon',5700,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Mussarela','Pizzas salgadas','Mussarela e tomate',5200,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Dois Queijos','Pizzas salgadas','Mussarela e requeijão cremoso',5600,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Três Queijos','Pizzas salgadas','Mussarela, provolone e requeijão cremoso',5800,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Quatro Queijos','Pizzas salgadas','Requeijão cremoso, mussarela, parmesão e provolone',6000,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Cinco Queijos','Pizzas salgadas','Mussarela, requeijão cremoso, provolone, parmesão e cheddar',6200,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Provolone','Pizzas salgadas','Provolone e azeitonas',5800,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Aliche','Pizzas salgadas','Filé de anchovas e parmesão',5700,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Atum','Pizzas salgadas','Atum e cebola',5200,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Bacalhau','Pizzas salgadas','Tomate, mussarela, cebola e bacalhau desfiado e temperado',6200,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Romana','Pizzas salgadas','Mussarela, aliche e tomate',5800,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Peruana','Pizzas salgadas','Atum, mussarela e cebola',5700,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Mexicana','Pizzas salgadas','Atum, champignon e mussarela',5800,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Portugali','Pizzas salgadas','Atum, cebola e cheddar',5800,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Flately','Pizzas salgadas','Mussarela de búfala, tomate seco e rúcula',5700,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Escarola','Pizzas salgadas','Escarola e mussarela',5200,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Brócolis','Pizzas salgadas','Brócolis, bacon e mussarela',5200,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Palmito','Pizzas salgadas','Mussarela e palmito',5700,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Milho verde','Pizzas salgadas','Mussarela e milho verde',5200,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Vegetariana','Pizzas salgadas','Mussarela, escarola, brócolis, ervilha, milho, palmito e tomate',5700,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Ceborela','Pizzas salgadas','Mussarela e cebola',5200,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Berinjela','Pizzas salgadas','Berinjela temperada, tomate seco, cebola e mussarela',5400,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Alho e Óleo','Pizzas salgadas','Parmesão e alho frito',5200,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Tomate Seco','Pizzas salgadas','Molho, mussarela e tomate seco',4800,'SAVORY',1,'PIZZAIOLO',0,1],
 ['Escondidinho de Carne Seca','Pizzas salgadas','Mussarela, tomate, carne seca desfiada, purê de batata e requeijão cremoso',7000,'SAVORY',1,'PIZZAIOLO',1,1],
 ['Escondidinho de Costela','Pizzas salgadas','Mussarela, tomate, costela desfiada, purê de batata e requeijão cremoso',7000,'SAVORY',1,'PIZZAIOLO',1,1],
 ['Banana Nevada','Pizzas doces','Mussarela, banana em rodelas e chocolate branco',6400,'SWEET',1,'PIZZAIOLO',0,1],
 ['Banoffe','Pizzas doces','Doce de leite, banana em rodelas, chocolate branco e canela em pó',6900,'SWEET',1,'PIZZAIOLO',0,1],
 ['Chocofesta','Pizzas doces','Chocolate ao leite, granulado, cereja e confetes',5700,'SWEET',1,'PIZZAIOLO',0,1],
 ['Chocolate com Morango','Pizzas doces','Chocolate ao leite, granulado e morango',6400,'SWEET',1,'PIZZAIOLO',0,1],
 ['Doce de Leite','Pizzas doces','Mussarela, doce de leite e coco ralado',6400,'SWEET',1,'PIZZAIOLO',0,1],
];
const cozinha=(categoria,itens)=>itens.map(([nome,preco,descricao=''])=>[nome,categoria,descricao,preco*100,'SAVORY',0,'KITCHEN',0,1]);
const portions=cozinha('Porções',[
 ['Fritas',35],
 ['Fritas com queijo e bacon',40],
 ['Fritas com cheddar e bacon',40],
 ['Calabresa acebolada',35],
 ['Provolone à milanesa',50],
 ['Frango a passarinho',35],
 ['Isca de frango à milanesa',40],
 ['Anéis de cebola',30],
 ['Salame',25],
 ['Frios',25,'Mussarela, presunto, palmito e azeitonas'],
 ['Isca de peixe à milanesa',50],
]);
const combos=cozinha('Combos',[
 ['Combo 1',50,'Batata frita, anéis de cebola e calabresa frita'],
 ['Combo 2',50,'Isca de frango e isca de peixe'],
 ['Combo 3',35,'Batata frita e calabresa frita'],
 ['Combo 4',45,'Tábua de frios e salame'],
]);
const bebidas=[
 ...['laranja','limão','abacaxi','abacaxi com hortelã','acerola','morango','maracujá','uva'].map(flavor=>['Suco de '+flavor,'Sucos','',1000,'SAVORY',0,'CASHIER',0,1]),
 ...[['lata 350 ml',600],['600 ml',800],['1 litro',1200],['2 litros',1700]].map(([tamanho,preco])=>['Refrigerante '+tamanho,'Refrigerantes','',preco,'SAVORY',0,'CASHIER',0,1]),
];
const bordas=[
 ['Mussarela',1200,1],
 ['Cheddar',1200,2],
 ['Requeijão cremoso',1200,3],
 ['Chocolate ao Leite',2000,4],
 ['Chocolate Branco',2000,5],
];
if(!menuOnly)for(const [nome,preco,sort] of bordas)await conexoes.execute(`INSERT INTO crust_options(name,price_cents,active,sort_order) VALUES(?,?,1,?) ON DUPLICATE KEY UPDATE price_cents=VALUES(price_cents),active=1,sort_order=VALUES(sort_order)`,[nome,preco,sort]);

const syncPhotoMenu=menuOnly||String(process.env.SYNC_PHOTO_MENU||'').trim()==='1';
const pizzasComPreparoNaCozinha=new Set(['Costela','Escondidinho de Costela','Carne Seca','Escondidinho de Carne Seca','Escarola','Bacalhau','Atum','Ki-Sabor','Flately','Berinjela','Pizza de Batata Frita']);
const catalogo=[...padroes.map(produto=>{const copia=[...produto];if(copia[6]==='PIZZAIOLO')copia[7]=Number(pizzasComPreparoNaCozinha.has(copia[0]));return copia;}),...portions,...combos,...bebidas];
const connection=await conexoes.getConnection();
try{
 await connection.beginTransaction();
 for(const [nome,categoria,descricao,preco,tipo,halfHalf,estacao,requiresPrep,disponivel] of catalogo){
 const [[existe]]=await connection.execute(`SELECT id FROM products WHERE name=? LIMIT 1`,[nome]);
 if(!existe){
  await connection.execute(`INSERT INTO products(name,category,description,price_cents,kind,half_half_enabled,station,requires_prep,available,featured,ingredients,allergens,food_info_reviewed) VALUES(?,?,?,?,?,?,?,?,?,0,?,NULL,0)`,[nome,categoria,descricao,preco,tipo,halfHalf,estacao,requiresPrep,disponivel,descricao]);
 }else if(syncPhotoMenu){
  await connection.execute(`UPDATE products SET category=?,description=?,price_cents=?,kind=?,half_half_enabled=?,station=?,requires_prep=?,available=?,ingredients=? WHERE name=?`,[categoria,descricao,preco,tipo,halfHalf,estacao,requiresPrep,disponivel,descricao,nome]);
 }
}
if(syncPhotoMenu){
 const nomes=catalogo.map(x=>x[0]),placeholders=nomes.map(()=>'?').join(',');
 await connection.execute(`UPDATE products SET available=0 WHERE (category LIKE 'Pizzas%' OR (category='Bebidas' AND name IN ('Coca-Cola lata 350 ml','Coca-Cola Zero lata 350 ml','Guaraná Antarctica lata 350 ml','Água mineral 500 ml'))) AND name NOT IN (${placeholders})`,nomes);
}

 await connection.commit();
 console.log('Produtos do cardápio:',catalogo.length);
}catch(e){await connection.rollback();throw e}finally{connection.release()}

if(!menuOnly){
const initialUsers=[
 ['MANAGER','INITIAL_MANAGER','Gerente'],
 ['WAITER','INITIAL_WAITER','Garçom local'],
 ['CASHIER','INITIAL_CASHIER','Caixa local'],
 ['KITCHEN','INITIAL_KITCHEN','Cozinha local'],
 ['PIZZAIOLO','INITIAL_PIZZAIOLO','Pizzaiolo local'],
 ['EXPEDITION','INITIAL_EXPEDITION','Expedição local'],
 ['COURIER','INITIAL_COURIER','Motoboy local'],
];
for(const [papel,prefix,fallbackName] of initialUsers){
 const codigo=String(process.env[`${prefix}_CODE`]||'').trim().toLowerCase(),pin=String(process.env[`${prefix}_PIN`]||''),nome=String(process.env[`${prefix}_NAME`]||fallbackName).trim().slice(0,120);
 if(!codigo||!pin)continue;
 const [[existente]]=await conexoes.execute(`SELECT id FROM users WHERE role=? AND active=1 LIMIT 1`,[papel]);
 if(!existente&&ambiente.nodeEnv==='production'&&!ambiente.deployDomain.endsWith('.test')){
   const {validateNewPin: validarNovoPin}=await import('../src/core/security.js');
   validarNovoPin(pin,ambiente);
 }
 if(!existente)await conexoes.execute(`INSERT INTO users(login_code,name,role,pin_hash,active) VALUES(?,?,?,?,1)`,[codigo,nome||fallbackName,papel,await gerarHashDoPin(pin)]);
}
}
console.log('Seed não destrutivo concluído.');await conexoes.end();
