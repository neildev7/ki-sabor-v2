import { Router } from 'express';
import { pool,tx } from '../db/pool.js';
import { randomToken,sha256,verifyPin,hmac } from '../core/security.js';
import { fail } from '../core/errors.js';
import { auth,csrf,readSessionToken,clearSessionCookie,setSessionCookie } from '../middleware/auth.js';
import { inactivityMinutes } from '../core/sessionPolicy.js';
import { MemoryLimiter } from '../core/rateLimiter.js';
const loginIpLimiter=new MemoryLimiter({windowMs:15*60_000,limit:50,maxKeys:5000});
const loginIdentityLimiter=new MemoryLimiter({windowMs:15*60_000,limit:8,maxKeys:10000});
const accountLimiter=new MemoryLimiter({windowMs:15*60_000,limit:15,maxKeys:10000});
const DUMMY_PIN_HASH='scrypt$16384$8$1$iJvEdMKBIXR8AYbcVrayaA==$gjw1L6O96HxVdbK710z7nfkM5g2Pi3X6SlbKtJtf3OQ=';
const tokenFor=(session,env)=>hmac('ks:csrf:v1:'+session,env.sessionSecret);
const userView=u=>({id:u.id,name:u.name,role:u.role});
const audit=(c,id,action)=>c.execute("INSERT INTO audit_log(user_id,action,entity_type,entity_id,data_json,created_at) VALUES(?,?,'USER',?,JSON_OBJECT(),NOW())",[id,action,String(id)]);
let checksInFlight=0;
export function authRouter(env){
 const r=Router();
 r.post('/login',async(req,res,next)=>{try{
   const ipHit=loginIpLimiter.hit(req.ip);
   if(!ipHit.allowed||checksInFlight>=8)fail('RATE_LIMITED',429);
   const code=typeof req.body?.code==='string'?req.body.code.trim().toLowerCase():'';
   const pin=typeof req.body?.pin==='string'?req.body.pin:'';
   if(!/^[a-z0-9._-]{2,40}$/.test(code)||!/^\d{6,12}$/.test(pin))fail('INVALID_PIN',401);
   const identity=sha256(code),pair=req.ip+':'+identity;
   if(!loginIdentityLimiter.hit(pair).allowed||!accountLimiter.hit(identity).allowed)fail('RATE_LIMITED',429);
   checksInFlight++;
   let u,pinOk;
   try{
     [[u]]=await pool.execute('SELECT id,login_code,name,role,pin_hash,active FROM users WHERE login_code=?',[code]);
     pinOk=await verifyPin(pin,u?.pin_hash||DUMMY_PIN_HASH);
   }finally{checksInFlight--}
   if(!u||!u.active||!pinOk)fail('INVALID_PIN',401);
   const session=randomToken(),csrfToken=tokenFor(session,env),minutes=inactivityMinutes(u.role);
   const old=readSessionToken(req,env);
   await tx(async c=>{
     const [[current]]=await c.execute('SELECT active,pin_hash,role FROM users WHERE id=? FOR UPDATE',[u.id]);
     if(!current?.active||current.pin_hash!==u.pin_hash||current.role!==u.role)fail('INVALID_PIN',401);
     if(old)await c.execute('DELETE FROM sessions WHERE token_hash=?',[sha256(old)]);
     await c.execute('DELETE FROM sessions WHERE user_id=? AND (expires_at<=NOW() OR created_at<=NOW()-INTERVAL 12 HOUR)',[u.id]);
     await c.execute('INSERT INTO sessions(user_id,token_hash,csrf_hash,expires_at,last_seen_at) VALUES(?,?,?,DATE_ADD(NOW(),INTERVAL ? MINUTE),NOW())',[u.id,sha256(session),sha256(csrfToken),minutes]);
     await audit(c,u.id,'SESSION_STARTED');
   });
   loginIdentityLimiter.reset(pair);accountLimiter.reset(identity);
   setSessionCookie(res,env,session,minutes*60);
   res.json({user:userView(u),csrfToken});
 }catch(e){next(e)}});
 r.get('/session',auth(env),async(req,res,next)=>{try{
   const csrfToken=tokenFor(readSessionToken(req,env),env);
   if(req.user.csrfHash!==sha256(csrfToken))await pool.execute('UPDATE sessions SET csrf_hash=? WHERE id=?',[sha256(csrfToken),req.user.sessionId]);
   res.json({user:userView(req.user),csrfToken});
 }catch(e){next(e)}});
 r.post('/logout',auth(env),csrf,async(req,res,next)=>{try{
   await tx(async c=>{
     await c.execute('DELETE FROM sessions WHERE id=? AND user_id=?',[req.user.sessionId,req.user.id]);
     await audit(c,req.user.id,'SESSION_ENDED');
   });
   clearSessionCookie(res,env);
   res.json({ok:true});
 }catch(e){next(e)}});
 return r;
}
