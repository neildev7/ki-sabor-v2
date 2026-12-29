import {fail} from '../core/errors.js';

// Quantities use thousandths of the ingredient's base unit.
export function quantityMilli(value,{zero=false}={}){
 const text=String(value??'').trim().replace(',','.');
 if(!/^\d{1,7}(?:\.\d{1,3})?$/.test(text))fail('INVALID_INPUT',400);
 const [whole,fraction='']=text.split('.');
 const amount=Number(whole)*1000+Number(fraction.padEnd(3,'0'));
 if(amount>1000000000||(!zero&&amount===0))fail('INVALID_INPUT',400);
 return amount;
}

function gcd(a,b){while(b){[a,b]=[b,a%b]}return a}
export function sumUsage(lines){
 const totals=new Map();
 for(const line of lines){
  const id=Number(line.ingredient_id),n=BigInt(line.quantity_milli)*BigInt(line.quantity)*BigInt(line.slice_count),
   d=BigInt(line.total_slices);
  if(d<=0n)fail('INVALID_INPUT',409);
  const [oldN,oldD]=totals.get(id)||[0n,1n];
  const common=gcd(oldD,d),den=oldD*(d/common),num=oldN*(d/common)+n*(oldD/common);
  const divisor=gcd(num,den);
  totals.set(id,[num/divisor,den/divisor]);
 }
 return [...totals].map(([ingredientId,[n,d]])=>({ingredientId,quantityMilli:Number((n*2n+d)/(2n*d))}))
  .filter(x=>x.quantityMilli>0);
}

// Capture the recipe version at order creation. Later edits do not change this plan.
export async function planOrderStock(c,orderId){
 const [flavors]=await c.execute(`SELECT oi.id item_id,f.position, r.id recipe_id
  FROM order_items oi JOIN order_item_flavors f ON f.order_item_id=oi.id
  LEFT JOIN stock_recipes r ON r.id=(SELECT MAX(r2.id) FROM stock_recipes r2
   WHERE r2.product_id=f.product_id AND r2.size_code=oi.size_code)
  WHERE oi.order_id=?`,[orderId]);
 const [lines]=await c.execute(`SELECT l.ingredient_id,l.quantity_milli,oi.quantity,f.slice_count,
  (SELECT SUM(f2.slice_count) FROM order_item_flavors f2 WHERE f2.order_item_id=oi.id) total_slices
  FROM order_items oi JOIN order_item_flavors f ON f.order_item_id=oi.id
  JOIN stock_recipes r ON r.id=(SELECT MAX(r2.id) FROM stock_recipes r2
   WHERE r2.product_id=f.product_id AND r2.size_code=oi.size_code)
  JOIN stock_recipe_lines l ON l.recipe_id=r.id WHERE oi.order_id=?`,[orderId]);
 // Uma ficha vazia cadastrada explicitamente significa consumo não controlado.
 await c.execute('INSERT INTO order_stock_plans(order_id,missing_recipes) VALUES(?,?)',
  [orderId,flavors.filter(f=>f.recipe_id==null).length]);
 for(const usage of sumUsage(lines))await c.execute(
  'INSERT INTO order_stock_usage(order_id,ingredient_id,quantity_milli) VALUES(?,?,?)',
  [orderId,usage.ingredientId,usage.quantityMilli]);
}

// Called in the settlement transaction. Cancelled and unpaid orders never deduct stock.
export async function assertStockAvailable(c,ingredientId,quantity){
 // Movimentos manuais e vendas compartilham o bloqueio do ingrediente.
 await c.execute('SELECT id FROM stock_ingredients WHERE id=? FOR UPDATE',[ingredientId]);
 const [moves]=await c.execute(
  'SELECT quantity_milli FROM stock_movements WHERE ingredient_id=? FOR UPDATE',[ingredientId]);
 const balance=moves.reduce((sum,move)=>sum+BigInt(move.quantity_milli),0n);
 if(balance<BigInt(quantity))fail('INSUFFICIENT_STOCK',409);
}

export async function consumeOrderStock(c,orderId){
 const [[plan]]=await c.execute('SELECT missing_recipes FROM order_stock_plans WHERE order_id=?',[orderId]);
 if(!plan||Number(plan.missing_recipes)>0)fail('STOCK_RECIPE_MISSING',409);
 const [usage]=await c.execute(
  'SELECT ingredient_id,quantity_milli FROM order_stock_usage WHERE order_id=? ORDER BY ingredient_id',[orderId]);
 for(const line of usage)await assertStockAvailable(c,line.ingredient_id,line.quantity_milli);
 await c.execute(`INSERT INTO stock_movements(ingredient_id,order_id,quantity_milli,kind,reason)
  SELECT ingredient_id,order_id,-quantity_milli,'CONSUMPTION','Venda finalizada'
  FROM order_stock_usage WHERE order_id=?
  ON DUPLICATE KEY UPDATE order_id=stock_movements.order_id`,[orderId]);
}
