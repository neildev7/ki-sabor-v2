import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {configureSyntheticStock} from './stock-fixture.js';

// Run explicitly against a freshly prepared, isolated test database.
if(process.env.DB_HOST!=='127.0.0.1'||!/^ki_sabor_test_[a-z0-9_]+$/.test(process.env.DB_NAME||'')){
 throw Error('Informe o banco MySQL isolado de teste.');
}
const {pool,tx}=await import('../../src/db/pool.js');
const {membersAtAnchor,visitAnchor,mergeTableVisits,splitTableVisit}=await import('../../src/services/tableMembers.js');
const {createAssistedOrder,completeTask,releaseExpedition,confirmTableDelivery}=await import('../../src/services/orders.js');
const {openShift,payOrders,closeShift}=await import('../../src/services/finance.js');
const {availableCredits,redeemReward,recordOrderEarning,assignEarning}=await import('../../src/services/loyalty.js');
await configureSyntheticStock(pool);

test('catálogo encaminha pré-preparo, porções, combos e bebidas às estações previstas',async()=>{
 const names=['Costela','Escondidinho de Costela','Carne Seca','Escondidinho de Carne Seca','Escarola','Bacalhau','Atum','Ki-Sabor','Flately','Berinjela','Pizza de Batata Frita'];
 const [rows]=await pool.query('SELECT name,station,requires_prep,category FROM products');
 for(const name of names){
  const product=rows.find(p=>p.name===name);
  assert.ok(product,name);assert.equal(product.station,'PIZZAIOLO');assert.equal(Number(product.requires_prep),1);
 }
 for(const p of rows.filter(p=>['Combos','Porções'].includes(p.category)))assert.equal(p.station,'KITCHEN');
 for(const p of rows.filter(p=>['Sucos','Refrigerantes'].includes(p.category)))assert.equal(p.station,'CASHIER');
});

test('pedido misto percorre as estações e chega à mesa',async()=>{
 const [products]=await pool.query("SELECT id,name FROM products WHERE name IN ('Calabresa','Costela','Fritas','Refrigerante lata 350 ml')");
 const ids=Object.fromEntries(products.map(p=>[p.name,p.id]));
 assert.equal(products.length,4);
 const [ingredient]=await pool.execute("INSERT INTO stock_ingredients(name,unit,minimum_milli) VALUES('Mussarela de teste','G',10000)");
 await pool.execute("INSERT INTO stock_movements(ingredient_id,quantity_milli,kind,reason) VALUES(?,500000,'ENTRY','Saldo inicial de teste')",[ingredient.insertId]);
 const [customer]=await pool.execute("INSERT INTO customers(name,phone) VALUES('Cliente de teste','12900000000')");
 await pool.execute('INSERT INTO loyalty_accounts(customer_id) VALUES(?)',[customer.insertId]);
 await pool.execute('UPDATE loyalty_program SET active=1,cents_per_point=1000,expiry_days=30 WHERE id=1');
 const [reward]=await pool.execute("INSERT INTO loyalty_rewards(name,points) VALUES('Benefício de teste',3)");
 for(const [name,amount] of [['Calabresa',100000],['Costela',120000]]){
  const [recipe]=await pool.execute("INSERT INTO stock_recipes(product_id,size_code) VALUES(?,'G')",[ids[name]]);
  await pool.execute('INSERT INTO stock_recipe_lines(recipe_id,ingredient_id,quantity_milli) VALUES(?,?,?)',[recipe.insertId,ingredient.insertId,amount]);
 }
 const items=['Calabresa','Costela','Fritas','Refrigerante lata 350 ml'].map(name=>({flavorIds:[ids[name]],sizeCode:'G',quantity:1}));
 const request={tableNumber:20,payload:{items},userId:null,idempotencyKey:randomUUID(),dataKey:process.env.DATA_ENCRYPTION_KEY};
 const order=await createAssistedOrder(request);
 await pool.execute("UPDATE orders SET customer_phone='12900000000' WHERE id=?",[order.orderId]);
 const retry=await createAssistedOrder(request);
 assert.equal(retry.orderId,order.orderId);
 const [newRecipe]=await pool.execute("INSERT INTO stock_recipes(product_id,size_code) VALUES(?,'G')",[ids.Calabresa]);
 await pool.execute('INSERT INTO stock_recipe_lines(recipe_id,ingredient_id,quantity_milli) VALUES(?,?,?)',[newRecipe.insertId,ingredient.insertId,500000]);
 const [[planned]]=await pool.execute('SELECT quantity_milli FROM order_stock_usage WHERE order_id=? AND ingredient_id=?',[order.orderId,ingredient.insertId]);
 assert.equal(Number(planned.quantity_milli),220000);
 const [[before]]=await pool.execute('SELECT COUNT(*) n FROM stock_movements WHERE order_id=?',[order.orderId]);
 assert.equal(Number(before.n),0);
 const [[table]]=await pool.query('SELECT id FROM tables WHERE number=20');
 await Promise.all([1,2].map(()=>tx(async c=>membersAtAnchor(c,await visitAnchor(c,table.id),'Ana'))));
 const members=await tx(async c=>{
  const result=await membersAtAnchor(c,await visitAnchor(c,table.id));
  await c.execute('UPDATE orders SET table_member_id=? WHERE id=?',[result.members[0].id,order.orderId]);
  return result.members;
 });
 assert.notEqual(members[0].id,members[1].id);
 const totals=await tx(async c=>membersAtAnchor(c,await visitAnchor(c,table.id)));
 assert.equal(totals.members[0].totalCents,order.totalCents);
 assert.equal(totals.members[1].totalCents,0);
 const [tasks]=await pool.execute(`SELECT k.id,k.station,k.task_type,k.status,p.name
  FROM kds_tasks k JOIN order_item_flavors f ON f.order_item_id=k.order_item_id
  JOIN products p ON p.id=f.product_id WHERE k.order_id=? ORDER BY k.id`,[order.orderId]);
 assert.deepEqual(tasks.map(t=>[t.name,t.station,t.task_type,t.status]),[
  ['Calabresa','PIZZAIOLO','MAKE','READY'],['Costela','KITCHEN','PREP','READY'],
  ['Costela','PIZZAIOLO','MAKE','WAITING'],['Fritas','KITCHEN','MAKE','READY']
 ]);
 for(const task of tasks)await completeTask({taskId:task.id,userId:null});
 await releaseExpedition({orderId:order.orderId,userId:null});
 await confirmTableDelivery({orderId:order.orderId,userId:null});
 const [[finished]]=await pool.execute('SELECT status FROM orders WHERE id=?',[order.orderId]);
 assert.equal(finished.status,'DELIVERED');
 const shift=await openShift({register:'UPPER',userId:1,openingCents:0,key:randomUUID()});
 const cash=Math.floor(order.totalCents/2);
 const payment=await payOrders({register:'UPPER',expectedShift:shift.shiftId,userId:1,orderIds:[order.orderId],
  parts:[{method:'CASH',amountCents:cash},{method:'PIX',amountCents:order.totalCents-cash}],
  includeService:false,key:randomUUID()});
 assert.equal(payment.totalCents,order.totalCents);
 const [[settled]]=await pool.execute('SELECT status FROM orders WHERE id=?',[order.orderId]);
 assert.equal(settled.status,'FINALIZED');
 const [[movement]]=await pool.execute('SELECT quantity_milli FROM stock_movements WHERE order_id=? AND ingredient_id=?',[order.orderId,ingredient.insertId]);
 assert.equal(Number(movement.quantity_milli),-220000);
 const credits=await tx(c=>availableCredits(c,customer.insertId));
 assert.equal(Number(credits[0].available),Math.floor(order.totalCents/1000));
 const redemption={customerId:customer.insertId,rewardId:reward.insertId,key:randomUUID()};
 const redeemed=await tx(c=>redeemReward(c,redemption));
 const repeated=await tx(c=>redeemReward(c,redemption));
 assert.equal(redeemed.id,repeated.id);
 const remaining=await tx(c=>availableCredits(c,customer.insertId));
 assert.equal(Number(remaining[0].available),Number(credits[0].available)-3);
 await assert.rejects(()=>tx(c=>redeemReward(c,{...redemption,key:randomUUID(),rewardId:reward.insertId+999})));
 const [anonymous]=await pool.execute("INSERT INTO orders(channel,status,total_cents,created_at,finalized_at) VALUES('COUNTER','FINALIZED',5000,NOW(),NOW())");
 await tx(c=>recordOrderEarning(c,anonymous.insertId));
 await tx(c=>assignEarning(c,anonymous.insertId,customer.insertId));
 const all=await tx(c=>availableCredits(c,customer.insertId));
 assert.equal(all.length,2);
 await pool.execute('UPDATE loyalty_credits SET expires_at=DATE_SUB(NOW(),INTERVAL 1 DAY) WHERE order_id=?',[anonymous.insertId]);
 assert.equal((await tx(c=>availableCredits(c,customer.insertId))).length,1);
 const closed=await closeShift({register:'UPPER',expectedShift:shift.shiftId,userId:1,countedCents:cash,key:randomUUID()});
 assert.equal(closed.differenceCents,0);
 const after=await tx(async c=>membersAtAnchor(c,await visitAnchor(c,table.id)));
 assert.deepEqual(after.members,[]);
});

test('agrupar e separar mesas mantém os pedidos ligados a participantes',async()=>{
 const [tables]=await pool.query('SELECT id,number FROM tables WHERE number IN (21,22) ORDER BY number');
 const [[product]]=await pool.query("SELECT id FROM products WHERE name='Calabresa'");
 for(const t of tables){
  const members=await tx(async c=>membersAtAnchor(c,await visitAnchor(c,t.id),'Pessoa '+t.number));
  const order=await createAssistedOrder({tableNumber:t.number,payload:{items:[{flavorIds:[product.id],sizeCode:'G',quantity:1}]},
   userId:null,idempotencyKey:randomUUID(),dataKey:process.env.DATA_ENCRYPTION_KEY});
  await pool.execute('UPDATE orders SET table_member_id=? WHERE id=?',[members.members[0].id,order.orderId]);
 }
 await tx(async c=>{
  const group=randomUUID();
  await c.query('UPDATE tables SET group_id=? WHERE id IN (?)',[group,tables.map(t=>t.id)]);
  await mergeTableVisits(c,tables.map(t=>t.id),tables[0].id);
 });
 const grouped=await tx(async c=>membersAtAnchor(c,await visitAnchor(c,tables[0].id)));
 assert.equal(grouped.members.length,2);
 await tx(async c=>{
  await c.execute('UPDATE tables SET group_id=NULL WHERE id IN (?,?)',tables.map(t=>t.id));
  await splitTableVisit(c,tables[1].id,[tables[0].id]);
 });
 const detached=await tx(async c=>membersAtAnchor(c,await visitAnchor(c,tables[1].id)));
 assert.equal(detached.members.length,1);
 assert.equal(detached.members[0].name,'Pessoa 22');
 assert.ok(detached.members[0].totalCents>0);
});

test('gestão de estoque e fidelidade persiste configurações e movimentos',async()=>{
 const {default:express}=await import('express');
 const {stockRouter}=await import('../../src/routes/stock.js');
 const {loyaltyRouter}=await import('../../src/routes/loyalty.js');
 const app=express();app.use(express.json());app.use('/stock',stockRouter());app.use('/loyalty',loyaltyRouter());
 const server=app.listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 async function call(path,method='GET',body){
  const response=await fetch(base+path,{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
  assert.equal(response.ok,true,path+' '+response.status);return response.json();
 }
 try{
  const ingredient=await call('/stock/ingredients','POST',{name:'Molho de teste',unit:'ML',minimum:'100'});
  const movement={ingredientId:ingredient.id,kind:'ENTRY',quantity:'500,5',reason:'Entrada de teste',requestKey:randomUUID()};
  const first=await call('/stock/movements','POST',movement);
  assert.equal((await call('/stock/movements','POST',movement)).id,first.id);
  const stock=await call('/stock');
  assert.equal(Number(stock.ingredients.find(i=>Number(i.id)===Number(ingredient.id)).balance_milli),500500);
  const product=stock.products.find(p=>p.name==='Calabresa');
  await call('/stock/recipes','POST',{productId:product.id,sizeCode:'G',lines:[{ingredientId:ingredient.id,quantity:'20'}]});
  assert.equal((await call('/stock')).recipes.some(r=>Number(r.ingredient_id)===Number(ingredient.id)),true);
  const loyalty=await call('/loyalty');
  assert.equal(loyalty.accounts.length>0,true);
  assert.equal(loyalty.redemptions.length>0,true);
  await call('/loyalty/program','PUT',{active:false,centsPerPoint:1000,expiryDays:30});
  assert.equal((await call('/loyalty')).rule.active,0);
 }finally{await new Promise(resolve=>server.close(resolve))}
});

test.after(async()=>{await pool.end()});
