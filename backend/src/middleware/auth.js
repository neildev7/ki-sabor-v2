import { pool } from '../db/pool.js';
import { sha256, timingEqual } from '../core/security.js';
import { fail } from '../core/errors.js';
import { inactivityMinutes } from '../core/sessionPolicy.js';

function cookies(header=''){
  const out=Object.create(null);
  for(const chunk of String(header).split(';')){
    const i=chunk.indexOf('='); if(i<1) continue;
    try{out[decodeURIComponent(chunk.slice(0,i).trim())]=decodeURIComponent(chunk.slice(i+1).trim())}catch{}
  }
  return out;
}
export function sessionCookieName(env){return env.nodeEnv==='production'?'__Host-ks_session':'ks_session'}
export function setSessionCookie(res,env,token,maxAgeSeconds){
  const bits=[`${sessionCookieName(env)}=${encodeURIComponent(token)}`,'Path=/','HttpOnly','SameSite=Strict',`Max-Age=${maxAgeSeconds}`];
  if(env.nodeEnv==='production')bits.push('Secure');res.setHeader('Set-Cookie',bits.join('; '));
}
export function clearSessionCookie(res,env){const bits=[`${sessionCookieName(env)}=`,'Path=/','HttpOnly','SameSite=Strict','Max-Age=0'];if(env.nodeEnv==='production')bits.push('Secure');res.setHeader('Set-Cookie',bits.join('; '));}
export function readSessionToken(req,env){
 const token=cookies(req.headers.cookie)[sessionCookieName(env)];
 return typeof token==='string'&&/^[A-Za-z0-9_-]{43}$/.test(token)?token:null;
}
export function auth(env){return async(req,res,next)=>{try{
  const token=readSessionToken(req,env);
  if(!token)fail('UNAUTHORIZED',401);
  const [[row]]=await pool.execute(`SELECT s.id session_id,s.csrf_hash,TIMESTAMPDIFF(SECOND,s.last_seen_at,NOW()) inactivity_seconds,
   TIMESTAMPDIFF(SECOND,s.created_at+INTERVAL 12 HOUR,NOW()) age_over_limit,
   u.id,u.login_code,u.name,u.role,u.active FROM sessions s JOIN users u ON u.id=s.user_id
   WHERE s.token_hash=? AND s.expires_at>NOW() AND s.created_at>NOW()-INTERVAL 12 HOUR`,[sha256(token)]);
  if(!row||!row.active)fail('UNAUTHORIZED',401);
  if(req.headers['x-ks-operator']&&req.headers['x-ks-operator']!==String(row.id)+'/'+row.role)fail('UNAUTHORIZED',401);
  const minutes=inactivityMinutes(row.role);
  if(Number(row.inactivity_seconds)>=minutes*60)fail('UNAUTHORIZED',401);
  req.user={id:row.id,loginCode:row.login_code,name:row.name,role:row.role,sessionId:row.session_id,csrfHash:row.csrf_hash};
  const write=!['GET','HEAD','OPTIONS'].includes(req.method);
  const validWrite=write&&req.headers['x-csrf-token']&&timingEqual(sha256(req.headers['x-csrf-token']),row.csrf_hash);
  const activity=req.headers['x-ks-active']==='1'||(validWrite&&!req.originalUrl.toLowerCase().includes('/heartbeat'));
  if(activity&&Number(row.inactivity_seconds)>=15&&(!write||validWrite)&&req.path!=='/logout'){
    const [updated]=await pool.execute(`UPDATE sessions SET last_seen_at=NOW(),expires_at=LEAST(DATE_ADD(NOW(),INTERVAL ? MINUTE),created_at+INTERVAL 12 HOUR)
      WHERE id=? AND expires_at>NOW() AND created_at>NOW()-INTERVAL 12 HOUR`,[minutes,row.session_id]);
    if(!updated.affectedRows)fail('UNAUTHORIZED',401);
    setSessionCookie(res,env,token,Math.min(minutes*60,Math.max(1,-Number(row.age_over_limit))));
  }
  next();
 }catch(e){next(e)}}}
export function csrf(req,res,next){if(['GET','HEAD','OPTIONS'].includes(req.method))return next();const token=req.headers['x-csrf-token'];if(!token||!timingEqual(sha256(token),req.user?.csrfHash||''))return next(Object.assign(new Error('CSRF'),{code:'FORBIDDEN',status:403}));next();}
export function roles(...allowed){return(req,res,next)=>allowed.includes(req.user?.role)?next():next(Object.assign(new Error(),{code:'FORBIDDEN',status:403}));}
