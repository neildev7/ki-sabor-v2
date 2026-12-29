import {Router} from 'express';
import {pool,tx} from '../db/pool.js';
import {fail} from '../core/errors.js';
import {quantityMilli,assertStockAvailable} from '../services/ingredientStock.js';

function id(value){
 const n=Number(value);
 if(!Number.isSafeInteger(n)||n<1)fail('INVALID_INPUT',400);
 return n;
}
function label(value,max){
 const s=typeof value==='string'?value.trim():'';
 if(s.length<2||s.length>max)fail('INVALID_INPUT',400);
 return s;
}
function handle(fn){return async(req,res,next)=>{try{await fn(req,res)}catch(e){next(e)}}}

// Mounted inside the existing management router.
export function stockRouter(){
 const r=Router();
 r.get('/',handle(async(req,res)=>{
  const [ingredients,products,sizes,recipes,movements,coverage]=await Promise.all([
   pool.query(`SELECT i.id,i.name,i.unit,i.minimum_milli,COALESCE(SUM(m.quantity_milli),0) balance_milli
    FROM stock_ingredients i LEFT JOIN stock_movements m ON m.ingredient_id=i.id GROUP BY i.id ORDER BY i.name`),
   pool.query('SELECT id,name,station FROM products ORDER BY name'),
   pool.query('SELECT code,name FROM global_sizes WHERE active=1 ORDER BY sort_order'),
   pool.query(`SELECT r.id,r.product_id,r.size_code,l.ingredient_id,l.quantity_milli
    FROM stock_recipes r LEFT JOIN stock_recipe_lines l ON l.recipe_id=r.id
    WHERE r.id=(SELECT MAX(r2.id) FROM stock_recipes r2 WHERE r2.product_id=r.product_id AND r2.size_code=r.size_code)
    ORDER BY r.id,l.ingredient_id`),
   pool.query(`SELECT m.id,m.kind,m.quantity_milli,m.reason,m.order_id,m.created_at,i.name,i.unit
    FROM stock_movements m JOIN stock_ingredients i ON i.id=m.ingredient_id ORDER BY m.id DESC LIMIT 100`),
   pool.query("SELECT COUNT(*) incomplete FROM order_stock_plans WHERE missing_recipes>0")
  ]);
  res.json({ingredients:ingredients[0],products:products[0],sizes:sizes[0],recipes:recipes[0],movements:movements[0],incompleteOrders:Number(coverage[0][0].incomplete)});
 }));
 r.post('/ingredients',handle(async(req,res)=>{
  const name=label(req.body?.name,100),unit=req.body?.unit;
  if(!['G','ML','UN'].includes(unit))fail('INVALID_INPUT',400);
  const minimum=quantityMilli(req.body?.minimum??'0',{zero:true});
  const [result]=await pool.execute('INSERT INTO stock_ingredients(name,unit,minimum_milli) VALUES(?,?,?)',[name,unit,minimum]);
  res.status(201).json({id:result.insertId});
 }));
 r.post('/recipes',handle(async(req,res)=>{
  const product=id(req.body?.productId),size=String(req.body?.sizeCode||'').trim().toUpperCase();
  if(!size||size.length>30)fail('INVALID_INPUT',400);
  if(!Array.isArray(req.body?.lines)||req.body.lines.length>100)fail('INVALID_INPUT',400);
  const lines=req.body.lines.map(l=>({id:id(l.ingredientId),quantity:quantityMilli(l.quantity)}));
  if(new Set(lines.map(l=>l.id)).size!==lines.length)fail('INVALID_INPUT',400);
  const recipeId=await tx(async c=>{
   const [[p]]=await c.execute('SELECT id FROM products WHERE id=? FOR UPDATE',[product]);
   const [[s]]=await c.execute('SELECT code FROM global_sizes WHERE code=? AND active=1',[size]);
   if(!p||!s)fail('INVALID_INPUT',400);
   if(lines.length){
    const [known]=await c.query('SELECT id FROM stock_ingredients WHERE id IN (?)',[lines.map(l=>l.id)]);
    if(known.length!==lines.length)fail('INVALID_INPUT',400);
   }
   const [created]=await c.execute('INSERT INTO stock_recipes(product_id,size_code) VALUES(?,?)',[product,size]);
   for(const l of lines)await c.execute('INSERT INTO stock_recipe_lines(recipe_id,ingredient_id,quantity_milli) VALUES(?,?,?)',[created.insertId,l.id,l.quantity]);
   return created.insertId;
  });
  res.status(201).json({id:recipeId});
 }));
 r.post('/movements',handle(async(req,res)=>{
  const ingredient=id(req.body?.ingredientId),kind=req.body?.kind,reason=label(req.body?.reason,200),
   key=label(req.body?.requestKey,80),quantity=quantityMilli(req.body?.quantity);
  if(!['ENTRY','ADJUSTMENT'].includes(kind))fail('INVALID_INPUT',400);
  const signed=kind==='ADJUSTMENT'&&req.body?.direction==='OUT'?-quantity:quantity;
  if(kind==='ADJUSTMENT'&&!['IN','OUT'].includes(req.body?.direction))fail('INVALID_INPUT',400);
  const movementId=await tx(async c=>{
   const [[i]]=await c.execute('SELECT id FROM stock_ingredients WHERE id=? FOR UPDATE',[ingredient]);
   if(!i)fail('INVALID_INPUT',404);
   const [[existing]]=await c.execute('SELECT id,ingredient_id,quantity_milli,kind,reason FROM stock_movements WHERE request_key=?',[key]);
   if(existing){
    if(Number(existing.ingredient_id)!==ingredient||Number(existing.quantity_milli)!==signed||existing.kind!==kind||existing.reason!==reason)fail('INVALID_INPUT',409);
    return existing.id;
   }
   if(signed<0)await assertStockAvailable(c,ingredient,-signed);
   const [created]=await c.execute('INSERT INTO stock_movements(ingredient_id,quantity_milli,kind,reason,request_key) VALUES(?,?,?,?,?)',[ingredient,signed,kind,reason,key]);
   return created.insertId;
  });
  res.status(201).json({id:movementId});
 }));
 return r;
}
