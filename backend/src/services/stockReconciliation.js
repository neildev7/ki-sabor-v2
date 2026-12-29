import {createHash} from 'node:crypto';
import {fail} from '../core/errors.js';
import {tx} from '../db/pool.js';
import {sumUsage} from './ingredientStock.js';

// Recalcula somente um plano incompleto após conferência explícita.
export async function reconcileOrderStock({orderId,expectedDigest,reason,operatorId,apply=false}) {
 if(!Number.isSafeInteger(orderId)||orderId<1)fail('INVALID_INPUT',400);
 if(apply&&(!Number.isSafeInteger(operatorId)||operatorId<1||typeof reason!=='string'||reason.trim().length<5||reason.length>200))
  fail('INVALID_INPUT',400);
 return tx(async c=>{
  const [[order]]=await c.execute('SELECT id,status FROM orders WHERE id=? FOR UPDATE',[orderId]);
  if(!order||['FINALIZED','CANCELLED'].includes(order.status))fail('ORDER_NOT_PAYABLE',409);
  const [paid]=await c.execute('SELECT receipt_id FROM receipt_allocations WHERE order_id=? FOR UPDATE',[orderId]);
  if(paid.length)fail('ORDER_NOT_PAYABLE',409);
  const [[plan]]=await c.execute('SELECT missing_recipes FROM order_stock_plans WHERE order_id=? FOR UPDATE',[orderId]);
  if(plan&&Number(plan.missing_recipes)===0)fail('INVALID_INPUT',409);
  const [flavors]=await c.execute(`SELECT oi.id item_id,oi.quantity,oi.size_code,f.product_id,f.position,f.slice_count
   FROM order_items oi JOIN order_item_flavors f ON f.order_item_id=oi.id
   WHERE oi.order_id=? ORDER BY oi.id,f.position FOR UPDATE`,[orderId]);
  if(!flavors.length)fail('INVALID_INPUT',409);
  const products=[...new Set(flavors.map(f=>Number(f.product_id)))].sort((a,b)=>a-b);
  await c.query('SELECT id FROM products WHERE id IN ('+products.map(()=>'?').join(',')+') ORDER BY id FOR UPDATE',products);
  const recipes=[],lines=[];
  for(const f of flavors){
   const [[recipe]]=await c.execute('SELECT id FROM stock_recipes WHERE product_id=? AND size_code=? ORDER BY id DESC LIMIT 1 FOR UPDATE',
    [f.product_id,f.size_code]);
   recipes.push({itemId:Number(f.item_id),position:Number(f.position),recipeId:recipe?Number(recipe.id):null});
   if(!recipe)continue;
   const [ingredients]=await c.execute('SELECT ingredient_id,quantity_milli FROM stock_recipe_lines WHERE recipe_id=? ORDER BY ingredient_id FOR UPDATE',[recipe.id]);
   const total=flavors.filter(x=>String(x.item_id)===String(f.item_id)).reduce((s,x)=>s+Number(x.slice_count),0);
   for(const i of ingredients)lines.push({...i,quantity:f.quantity,slice_count:f.slice_count,total_slices:total});
  }
  const [previous]=await c.execute('SELECT ingredient_id,quantity_milli FROM order_stock_usage WHERE order_id=? ORDER BY ingredient_id FOR UPDATE',[orderId]);
  const usage=sumUsage(lines).sort((a,b)=>a.ingredientId-b.ingredientId);
  const missing=recipes.filter(r=>r.recipeId==null).length;
  const preview={orderId,status:order.status,missing,recipes,previous:previous.map(x=>({ingredientId:Number(x.ingredient_id),quantityMilli:Number(x.quantity_milli)})),usage};
  const digest=createHash('sha256').update(JSON.stringify(preview)).digest('hex');
  if(!apply)return {...preview,digest,applied:false};
  if(missing||expectedDigest!==digest)fail('INVALID_INPUT',409);
  await c.execute('DELETE FROM order_stock_usage WHERE order_id=?',[orderId]);
  for(const u of usage)await c.execute('INSERT INTO order_stock_usage(order_id,ingredient_id,quantity_milli) VALUES(?,?,?)',
   [orderId,u.ingredientId,u.quantityMilli]);
  await c.execute(`INSERT INTO order_stock_plans(order_id,missing_recipes) VALUES(?,0)
   ON DUPLICATE KEY UPDATE missing_recipes=0`,[orderId]);
  await c.execute('INSERT INTO audit_log(user_id,action,entity_type,entity_id,data_json,created_at) VALUES(?,?,?,?,?,NOW())',
   [operatorId,'STOCK_PLAN_RECONCILED','ORDER',String(orderId),JSON.stringify({reason:reason.trim(),digest,before:preview})]);
  return {...preview,digest,applied:true};
 });
}
