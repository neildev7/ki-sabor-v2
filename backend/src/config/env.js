import crypto from 'node:crypto';
import {whatsappSettings} from './whatsapp.js';
export function loadEnv(e=process.env){
  const production=e.NODE_ENV==='production';
  const env={
    publicDemo:e.KS_PUBLIC_DEMO==='1',nodeEnv:e.NODE_ENV||'development',port:Number(e.PORT||3000),appOrigin:normalizeOrigin(e.APP_ORIGIN||'http://localhost:8080'),deployDomain:String(e.DEPLOY_DOMAIN||'').trim().toLowerCase(),
    db:{host:e.DB_HOST||'127.0.0.1',port:Number(e.DB_PORT||3306),database:e.DB_NAME||'ki_sabor',user:e.DB_USER||'ki_sabor_app',password:e.DB_PASSWORD||''},
    sessionSecret:e.SESSION_SECRET||'',dataKey:e.DATA_ENCRYPTION_KEY||'',previousDataKey:e.DATA_ENCRYPTION_KEY_PREVIOUS||'',
    googleRoutesKey:e.GOOGLE_ROUTES_API_KEY||'',deliveryOrigin:e.DELIVERY_ORIGIN?.trim()||'Av. Mal. Argôlo, 686 - Vila Santa Edwiges, Lorena - SP, 12606-452',
    privacyContact:e.PRIVACY_CONTACT||'',uploadDir:e.UPLOAD_DIR||'/data/uploads',trustProxy:String(e.TRUST_PROXY||'0')==='1',demoDelivery:!production&&e.DEMO_OPERATION_READY==='1'&&!e.GOOGLE_ROUTES_API_KEY
  };
  env.whatsapp=whatsappSettings(e);
  if(production&&env.publicDemo){
    const end=Number(e.END_TIME);
    const demoHost=/^[a-z0-9-]+\.trycloudflare\.com$/.test(env.deployDomain)
      ||(e.KS_DEMO_TEMP==='1'&&/^[a-f0-9]{14,32}\.app\.lhr\.life$/.test(env.deployDomain));
    if(!demoHost||!Number.isSafeInteger(end)||end<=Date.now()||end>Date.now()+86400000)throw new Error('Invalid demo configuration');
    env.demoEndsAt=end;
  }
  if(production)validateProductionEnv(env);
  return env;
}
export function validateProductionEnv(env,nodeMajor=process.versions.node.split('.')[0]){
  if(String(nodeMajor)!=='24') throw new Error('Production requires Node 24');
  if(env.db.user==='root'||String(env.db.password||'').length<16) throw new Error('Unsafe MySQL runtime credentials');
  if(!/^https:\/\//.test(env.appOrigin)||/(^|\.)localhost$|^127\.|^0\.0\.0\.0$|^\[::1\]$/i.test(new URL(env.appOrigin).hostname)) throw new Error('APP_ORIGIN must be a real HTTPS origin');
  if(!env.deployDomain||new URL(env.appOrigin).hostname.toLowerCase()!==env.deployDomain) throw new Error('DEPLOY_DOMAIN must match APP_ORIGIN hostname');
  if(!env.trustProxy) throw new Error('TRUST_PROXY=1 is required behind Caddy');
  if(String(env.sessionSecret||'').length<48) throw new Error('SESSION_SECRET too short');
  if(!isBase64Key32(env.dataKey)) throw new Error('DATA_ENCRYPTION_KEY must be base64 for exactly 32 bytes');
  if(env.previousDataKey&&!isBase64Key32(env.previousDataKey)) throw new Error('DATA_ENCRYPTION_KEY_PREVIOUS must be base64 for exactly 32 bytes');
  if(env.sessionSecret===env.dataKey||env.sessionSecret===env.previousDataKey) throw new Error('SESSION_SECRET must be separate from data encryption keys');
  if(env.previousDataKey&&env.previousDataKey===env.dataKey) throw new Error('Previous and current data keys must differ');
  return env;
}
export function normalizeOrigin(value){
  let u;try{u=new URL(String(value||''))}catch{throw new Error('APP_ORIGIN must be a valid origin')}
  if(u.username||u.password||u.search||u.hash||(u.pathname&&u.pathname!=='/'))throw new Error('APP_ORIGIN must contain only scheme, host and optional port');
  if(!['http:','https:'].includes(u.protocol))throw new Error('APP_ORIGIN must use HTTP or HTTPS');
  return u.origin;
}
export function isPublicProductionOrigin(value){
  try{const u=new URL(normalizeOrigin(value));const h=u.hostname.toLowerCase();if(u.protocol!=='https:')return false;if(h==='localhost'||h.endsWith('.localhost')||h.endsWith('.test')||h.endsWith('.invalid')||h.endsWith('.example')||h.endsWith('.local'))return false;if(h==='0.0.0.0'||h==='::1')return false;if(/^127\./.test(h)||/^10\./.test(h)||/^192\.168\./.test(h)||/^169\.254\./.test(h))return false;const m=h.match(/^172\.(\d+)\./);if(m&&Number(m[1])>=16&&Number(m[1])<=31)return false;return h.includes('.')||/^\d+\.\d+\.\d+\.\d+$/.test(h)}catch{return false}
}
function isBase64Key32(value){try{return typeof value==='string'&&/^[A-Za-z0-9+/]+={0,2}$/.test(value)&&Buffer.from(value,'base64').length===32}catch{return false}}
export function keyFingerprint(value){return value?crypto.createHash('sha256').update(value).digest('hex').slice(0,16):null;}
