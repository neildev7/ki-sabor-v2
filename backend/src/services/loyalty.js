import {fail} from '../core/errors.js';

// Credits are created at settlement using the rule in effect at that moment.
export async function recordOrderEarning(c,orderId){
 const [[rule]]=await c.query('SELECT active,cents_per_point,expiry_days FROM loyalty_program WHERE id=1');
 if(!rule?.active||!rule.cents_per_point)return;
 const [[order]]=await c.execute("SELECT total_cents,customer_phone,finalized_at FROM orders WHERE id=? AND status='FINALIZED'",[orderId]);
 if(!order)return;
 const points=Math.floor(Number(order.total_cents)/Number(rule.cents_per_point));
 if(points<1)return;
 let account=null;
 if(order.customer_phone){
  [[account]]=await c.execute(`SELECT a.customer_id FROM loyalty_accounts a JOIN customers c ON c.id=a.customer_id
   WHERE c.phone=? AND a.enrolled_at<=? FOR UPDATE`,[order.customer_phone,order.finalized_at]);
 }
 await c.execute(`INSERT INTO loyalty_credits(order_id,customer_id,points,expires_at)
  VALUES(?,?,?,IF(? IS NULL,NULL,DATE_ADD(?,INTERVAL ? DAY)))
  ON DUPLICATE KEY UPDATE order_id=loyalty_credits.order_id`,
  [orderId,account?.customer_id??null,points,rule.expiry_days,order.finalized_at,rule.expiry_days]);
}

export async function availableCredits(c,customerId){
 const [rows]=await c.execute(`SELECT x.order_id,x.points,x.expires_at,
  x.points-COALESCE((SELECT SUM(a.points) FROM loyalty_allocations a WHERE a.order_id=x.order_id),0) available
  FROM loyalty_credits x WHERE x.customer_id=? AND (x.expires_at IS NULL OR x.expires_at>NOW())
  ORDER BY x.expires_at IS NULL,x.expires_at,x.order_id`,[customerId]);
 return rows.filter(x=>Number(x.available)>0);
}

export async function assignEarning(c,orderId,customerId){
 const [[account]]=await c.execute('SELECT enrolled_at FROM loyalty_accounts WHERE customer_id=? FOR UPDATE',[customerId]);
 if(!account)fail('INVALID_INPUT',404);
 const [[credit]]=await c.execute(`SELECT x.customer_id,x.expires_at,o.finalized_at FROM loyalty_credits x
  JOIN orders o ON o.id=x.order_id WHERE x.order_id=? FOR UPDATE`,[orderId]);
 if(!credit||credit.customer_id!=null||new Date(credit.finalized_at)<new Date(account.enrolled_at)
  ||(credit.expires_at&&new Date(credit.expires_at)<=new Date()))fail('INVALID_INPUT',409);
 await c.execute('UPDATE loyalty_credits SET customer_id=? WHERE order_id=?',[customerId,orderId]);
}

export async function redeemReward(c,{customerId,rewardId,key}){
 const [[account]]=await c.execute('SELECT customer_id FROM loyalty_accounts WHERE customer_id=? FOR UPDATE',[customerId]);
 if(!account)fail('INVALID_INPUT',404);
 const [[previous]]=await c.execute('SELECT id,customer_id,reward_id,points FROM loyalty_redemptions WHERE request_key=?',[key]);
 if(previous){
  if(Number(previous.customer_id)!==customerId||Number(previous.reward_id)!==rewardId)fail('INVALID_INPUT',409);
  return {id:previous.id,points:Number(previous.points)};
 }
 const [[reward]]=await c.execute('SELECT id,points FROM loyalty_rewards WHERE id=? AND active=1 FOR UPDATE',[rewardId]);
 if(!reward)fail('INVALID_INPUT',404);
 const credits=await availableCredits(c,customerId),cost=Number(reward.points);
 if(credits.reduce((n,x)=>n+Number(x.available),0)<cost)fail('INSUFFICIENT_POINTS',409);
 const [created]=await c.execute('INSERT INTO loyalty_redemptions(customer_id,reward_id,points,request_key) VALUES(?,?,?,?)',[customerId,rewardId,cost,key]);
 let remaining=cost;
 for(const credit of credits){
  const take=Math.min(remaining,Number(credit.available));
  if(take)await c.execute('INSERT INTO loyalty_allocations(redemption_id,order_id,points) VALUES(?,?,?)',[created.insertId,credit.order_id,take]);
  remaining-=take;if(!remaining)break;
 }
 return {id:created.insertId,points:cost};
}
