import {Router} from 'express';
import {pool,tx} from '../db/pool.js';
import {fail} from '../core/errors.js';
import {assignEarning,redeemReward} from '../services/loyalty.js';

function positive(value,max=Number.MAX_SAFE_INTEGER){
 const n=Number(value);if(!Number.isSafeInteger(n)||n<1||n>max)fail('INVALID_INPUT',400);return n;
}
function handle(fn){return async(req,res,next)=>{try{await fn(req,res)}catch(e){next(e)}}}

// Mounted inside the existing management router.
export function loyaltyRouter(){
 const r=Router();
 r.get('/',handle(async(req,res)=>{
  const search=String(req.query.search||'').trim().slice(0,100);
  const [rule,rewards,accounts,pending,redemptions]=await Promise.all([
   pool.query('SELECT active,cents_per_point,expiry_days FROM loyalty_program WHERE id=1'),
   pool.query('SELECT id,name,points,active FROM loyalty_rewards ORDER BY id DESC'),
   pool.execute(`SELECT a.customer_id,c.name,a.enrolled_at,
    COALESCE((SELECT SUM(x.points-COALESCE((SELECT SUM(z.points) FROM loyalty_allocations z WHERE z.order_id=x.order_id),0))
     FROM loyalty_credits x WHERE x.customer_id=a.customer_id AND (x.expires_at IS NULL OR x.expires_at>NOW())),0) balance
    FROM loyalty_accounts a JOIN customers c ON c.id=a.customer_id WHERE c.name LIKE ? ORDER BY c.name LIMIT 200`,['%'+search+'%']),
   pool.query(`SELECT order_id,points,expires_at FROM loyalty_credits WHERE customer_id IS NULL
    AND (expires_at IS NULL OR expires_at>NOW()) ORDER BY order_id DESC LIMIT 100`),
   pool.query(`SELECT r.id,r.customer_id,c.name customer_name,r.points,w.name reward_name,r.created_at
    FROM loyalty_redemptions r JOIN customers c ON c.id=r.customer_id JOIN loyalty_rewards w ON w.id=r.reward_id
    ORDER BY r.id DESC LIMIT 100`)
  ]);
  res.json({rule:rule[0][0],rewards:rewards[0],accounts:accounts[0],pending:pending[0],redemptions:redemptions[0]});
 }));
 r.put('/program',handle(async(req,res)=>{
  if(typeof req.body?.active!=='boolean')fail('INVALID_INPUT',400);
  const rate=req.body.centsPerPoint==null?null:positive(req.body.centsPerPoint,1000000000);
  const expiry=req.body.expiryDays==null?null:positive(req.body.expiryDays,3650);
  if(req.body.active&&!rate)fail('INVALID_INPUT',400);
  await pool.execute('UPDATE loyalty_program SET active=?,cents_per_point=?,expiry_days=? WHERE id=1',[req.body.active?1:0,rate,expiry]);
  res.json({ok:true});
 }));
 r.get('/accounts/:id/history',handle(async(req,res)=>{
  const customer=positive(req.params.id);
  const [credits,redemptions]=await Promise.all([
   pool.execute('SELECT order_id,points,expires_at,created_at FROM loyalty_credits WHERE customer_id=? ORDER BY order_id DESC LIMIT 100',[customer]),
   pool.execute(`SELECT r.id,r.points,r.created_at,w.name FROM loyalty_redemptions r
    JOIN loyalty_rewards w ON w.id=r.reward_id WHERE r.customer_id=? ORDER BY r.id DESC LIMIT 100`,[customer])
  ]);
  res.json({credits:credits[0],redemptions:redemptions[0]});
 }));
 r.post('/accounts',handle(async(req,res)=>{
  const customer=positive(req.body?.customerId);
  await tx(async c=>{
   const [[found]]=await c.execute('SELECT id FROM customers WHERE id=? FOR UPDATE',[customer]);
   if(!found)fail('INVALID_INPUT',404);
   await c.execute('INSERT INTO loyalty_accounts(customer_id) VALUES(?) ON DUPLICATE KEY UPDATE customer_id=loyalty_accounts.customer_id',[customer]);
  });
  res.status(201).json({ok:true});
 }));
 r.post('/rewards',handle(async(req,res)=>{
  const name=String(req.body?.name||'').trim(),points=positive(req.body?.points,1000000000);
  if(name.length<2||name.length>120)fail('INVALID_INPUT',400);
  const [r]=await pool.execute('INSERT INTO loyalty_rewards(name,points) VALUES(?,?)',[name,points]);
  res.status(201).json({id:r.insertId});
 }));
 r.put('/rewards/:id',handle(async(req,res)=>{
  const reward=positive(req.params.id);
  if(typeof req.body?.active!=='boolean')fail('INVALID_INPUT',400);
  const [result]=await pool.execute('UPDATE loyalty_rewards SET active=? WHERE id=?',[req.body.active?1:0,reward]);
  if(!result.affectedRows)fail('INVALID_INPUT',404);
  res.json({ok:true});
 }));
 r.post('/assignments',handle(async(req,res)=>{
  const order=positive(req.body?.orderId),customer=positive(req.body?.customerId);
  await tx(c=>assignEarning(c,order,customer));res.json({ok:true});
 }));
 r.post('/redemptions',handle(async(req,res)=>{
  const customerId=positive(req.body?.customerId),rewardId=positive(req.body?.rewardId),key=String(req.body?.requestKey||'');
  if(key.length<16||key.length>80)fail('INVALID_INPUT',400);
  const result=await tx(c=>redeemReward(c,{customerId,rewardId,key}));
  res.status(201).json(result);
 }));
 return r;
}
