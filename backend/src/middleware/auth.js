import { pool as conexoes } from '../db/pool.js';
import { sha256, timingEqual as compararEmTempoConstante } from '../core/security.js';
import { fail as falhar } from '../core/errors.js';
import { inactivityMinutes as minutosDeInatividade } from '../core/sessionPolicy.js';

function cookies(header=''){
  const saida=Object.create(null);
  for(const chunk of String(header).split(';')){
    const i=chunk.indexOf('='); if(i<1) continue;
    try{saida[decodeURIComponent(chunk.slice(0,i).trim())]=decodeURIComponent(chunk.slice(i+1).trim())}catch{}
  }
  return saida;
}
export function sessionCookieName(ambiente){return ambiente.nodeEnv==='production'?'__Host-ks_session':'ks_session';}

function definirCookieDaSessao(resposta, ambiente, token, maxAgeSeconds) {
  const bits=[`${sessionCookieName(ambiente)}=${encodeURIComponent(token)}`,'Path=/','HttpOnly','SameSite=Strict',`Max-Age=${maxAgeSeconds}`];
  if(ambiente.nodeEnv==='production')bits.push('Secure');resposta.setHeader('Set-Cookie',bits.join('; '));
}

export { definirCookieDaSessao as setSessionCookie };
function limparCookieDaSessao(resposta, ambiente) {const bits=[`${sessionCookieName(ambiente)}=`,'Path=/','HttpOnly','SameSite=Strict','Max-Age=0'];if(ambiente.nodeEnv==='production')bits.push('Secure');resposta.setHeader('Set-Cookie',bits.join('; '));}
export { limparCookieDaSessao as clearSessionCookie };

function lerTokenDaSessao(requisicao, ambiente) {
 const token=cookies(requisicao.headers.cookie)[sessionCookieName(ambiente)];
 return typeof token==='string'&&/^[A-Za-z0-9_-]{43}$/.test(token)?token:null;
}

export { lerTokenDaSessao as readSessionToken };
export function auth(ambiente){return async(requisicao,resposta,proximo)=>{try{
  const token=lerTokenDaSessao(requisicao,ambiente);
  if(!token)falhar('UNAUTHORIZED',401);
  const [[linha]]=await conexoes.execute(`SELECT s.id session_id,s.csrf_hash,TIMESTAMPDIFF(SECOND,s.last_seen_at,NOW()) inactivity_seconds,
   TIMESTAMPDIFF(SECOND,s.created_at+INTERVAL 12 HOUR,NOW()) age_over_limit,
   u.id,u.login_code,u.name,u.role,u.active FROM sessions s JOIN users u ON u.id=s.user_id
   WHERE s.token_hash=? AND s.expires_at>NOW() AND s.created_at>NOW()-INTERVAL 12 HOUR`,[sha256(token)]);
  if(!linha||!linha.active)falhar('UNAUTHORIZED',401);
  if(requisicao.headers['x-ks-operator']&&requisicao.headers['x-ks-operator']!==String(linha.id)+'/'+linha.role)falhar('UNAUTHORIZED',401);
  const minutos=minutosDeInatividade(linha.role);
  if(Number(linha.inactivity_seconds)>=minutos*60)falhar('UNAUTHORIZED',401);
  requisicao.user={id:linha.id,loginCode:linha.login_code,name:linha.name,role:linha.role,sessionId:linha.session_id,csrfHash:linha.csrf_hash};
  const gravar=!['GET','HEAD','OPTIONS'].includes(requisicao.method);
  const validWrite=gravar&&requisicao.headers['x-csrf-token']&&compararEmTempoConstante(sha256(requisicao.headers['x-csrf-token']),linha.csrf_hash);
  const activity=requisicao.headers['x-ks-active']==='1'||(validWrite&&!requisicao.originalUrl.toLowerCase().includes('/heartbeat'));
  if(activity&&Number(linha.inactivity_seconds)>=15&&(!gravar||validWrite)&&requisicao.path!=='/logout'){
    const [updated]=await conexoes.execute(`UPDATE sessions SET last_seen_at=NOW(),expires_at=LEAST(DATE_ADD(NOW(),INTERVAL ? MINUTE),created_at+INTERVAL 12 HOUR)
      WHERE id=? AND expires_at>NOW() AND created_at>NOW()-INTERVAL 12 HOUR`,[minutos,linha.session_id]);
    if(!updated.affectedRows)falhar('UNAUTHORIZED',401);
    definirCookieDaSessao(resposta,ambiente,token,Math.min(minutos*60,Math.max(1,-Number(linha.age_over_limit))));
  }
  proximo();
 }catch(e){proximo(e)}};}
export function csrf(requisicao,resposta,proximo){if(['GET','HEAD','OPTIONS'].includes(requisicao.method))return proximo();const token=requisicao.headers['x-csrf-token'];if(!token||!compararEmTempoConstante(sha256(token),requisicao.user?.csrfHash||''))return proximo(Object.assign(new Error('CSRF'),{code:'FORBIDDEN',status:403}));proximo();}
function papeis(...permitido) {return (requisicao,resposta,proximo)=>permitido.includes(requisicao.user?.role)?proximo():proximo(Object.assign(new Error(),{code:'FORBIDDEN',status:403}));}
export { papeis as roles };
