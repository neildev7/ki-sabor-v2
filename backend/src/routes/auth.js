import { Router } from 'express';
import { pool as conexoes,tx as transacao } from '../db/pool.js';
import { randomToken as gerarTokenAleatorio,sha256,verifyPin as verificarPin,hmac } from '../core/security.js';
import { fail as falhar } from '../core/errors.js';
import { auth,csrf,readSessionToken as lerTokenDaSessao,clearSessionCookie as limparCookieDaSessao,setSessionCookie as definirCookieDaSessao } from '../middleware/auth.js';
import { inactivityMinutes as minutosDeInatividade } from '../core/sessionPolicy.js';
import { MemoryLimiter as LimitadorEmMemoria } from '../core/rateLimiter.js';
const loginIpLimiter=new LimitadorEmMemoria({windowMs:15*60_000,limit:50,maxKeys:5000});
const loginIdentityLimiter=new LimitadorEmMemoria({windowMs:15*60_000,limit:8,maxKeys:10000});
const accountLimiter=new LimitadorEmMemoria({windowMs:15*60_000,limit:15,maxKeys:10000});
const DUMMY_PIN_HASH='scrypt$16384$8$1$iJvEdMKBIXR8AYbcVrayaA==$gjw1L6O96HxVdbK710z7nfkM5g2Pi3X6SlbKtJtf3OQ=';
const tokenFor=(sessao,ambiente)=>hmac('ks:csrf:v1:'+sessao,ambiente.sessionSecret);
const userView=u=>({id:u.id,name:u.name,role:u.role});
const registrarAuditoria=(c,id,acao)=>c.execute("INSERT INTO audit_log(user_id,action,entity_type,entity_id,data_json,created_at) VALUES(?,?,'USER',?,JSON_OBJECT(),NOW())",[id,acao,String(id)]);
let checksInFlight=0;

function roteadorDeAutenticacao(ambiente) {
 const r=Router();
 r.post('/login',async(requisicao,resposta,proximo)=>{try{
   const ipHit=loginIpLimiter.hit(requisicao.ip);
   if(!ipHit.allowed||checksInFlight>=8)falhar('RATE_LIMITED',429);
   const codigo=typeof requisicao.body?.code==='string'?requisicao.body.code.trim().toLowerCase():'';
   const pin=typeof requisicao.body?.pin==='string'?requisicao.body.pin:'';
   if(!/^[a-z0-9._-]{2,40}$/.test(codigo)||!/^\d{6,12}$/.test(pin))falhar('INVALID_PIN',401);
   const identity=sha256(codigo),pair=requisicao.ip+':'+identity;
   if(!loginIdentityLimiter.hit(pair).allowed||!accountLimiter.hit(identity).allowed)falhar('RATE_LIMITED',429);
   checksInFlight++;
   let u,pinOk;
   try{
     [[u]]=await conexoes.execute('SELECT id,login_code,name,role,pin_hash,active FROM users WHERE login_code=?',[codigo]);
     pinOk=await verificarPin(pin,u?.pin_hash||DUMMY_PIN_HASH);
   }finally{checksInFlight--}
   if(!u||!u.active||!pinOk)falhar('INVALID_PIN',401);
   const sessao=gerarTokenAleatorio(),csrfToken=tokenFor(sessao,ambiente),minutos=minutosDeInatividade(u.role);
   const anterior=lerTokenDaSessao(requisicao,ambiente);
   await transacao(async c=>{
     const [[atual]]=await c.execute('SELECT active,pin_hash,role FROM users WHERE id=? FOR UPDATE',[u.id]);
     if(!atual?.active||atual.pin_hash!==u.pin_hash||atual.role!==u.role)falhar('INVALID_PIN',401);
     if(anterior)await c.execute('DELETE FROM sessions WHERE token_hash=?',[sha256(anterior)]);
     await c.execute('DELETE FROM sessions WHERE user_id=? AND (expires_at<=NOW() OR created_at<=NOW()-INTERVAL 12 HOUR)',[u.id]);
     await c.execute('INSERT INTO sessions(user_id,token_hash,csrf_hash,expires_at,last_seen_at) VALUES(?,?,?,DATE_ADD(NOW(),INTERVAL ? MINUTE),NOW())',[u.id,sha256(sessao),sha256(csrfToken),minutos]);
     await registrarAuditoria(c,u.id,'SESSION_STARTED');
   });
   loginIdentityLimiter.reset(pair);accountLimiter.reset(identity);
   definirCookieDaSessao(resposta,ambiente,sessao,minutos*60);
   resposta.json({user:userView(u),csrfToken});
 }catch(e){proximo(e)}});
 r.get('/session',auth(ambiente),async(requisicao,resposta,proximo)=>{try{
   const csrfToken=tokenFor(lerTokenDaSessao(requisicao,ambiente),ambiente);
   if(requisicao.user.csrfHash!==sha256(csrfToken))await conexoes.execute('UPDATE sessions SET csrf_hash=? WHERE id=?',[sha256(csrfToken),requisicao.user.sessionId]);
   resposta.json({user:userView(requisicao.user),csrfToken});
 }catch(e){proximo(e)}});
 r.post('/logout',auth(ambiente),csrf,async(requisicao,resposta,proximo)=>{try{
   await transacao(async c=>{
     await c.execute('DELETE FROM sessions WHERE id=? AND user_id=?',[requisicao.user.sessionId,requisicao.user.id]);
     await registrarAuditoria(c,requisicao.user.id,'SESSION_ENDED');
   });
   limparCookieDaSessao(resposta,ambiente);
   resposta.json({ok:true});
 }catch(e){proximo(e)}});
 return r;
}

export { roteadorDeAutenticacao as authRouter };
