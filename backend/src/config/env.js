import crypto from 'node:crypto';
import {whatsappSettings as configuracoesDoWhatsApp} from './whatsapp.js';

function carregarAmbiente(e=process.env) {
  const production=e.NODE_ENV==='production';
  const ambiente={
    publicDemo:e.KS_PUBLIC_DEMO==='1',nodeEnv:e.NODE_ENV||'development',host:e.HOST||(production?'0.0.0.0':'127.0.0.1'),port:Number(e.PORT||3000),appOrigin:normalizarOrigem(e.APP_ORIGIN||'http://localhost:8080'),deployDomain:String(e.DEPLOY_DOMAIN||'').trim().toLowerCase(),
    db:{host:e.DB_HOST||'127.0.0.1',port:Number(e.DB_PORT||3306),database:e.DB_NAME||'ki_sabor',user:e.DB_USER||'ki_sabor_app',password:e.DB_PASSWORD||''},
    sessionSecret:e.SESSION_SECRET||'',dataKey:e.DATA_ENCRYPTION_KEY||'',previousDataKey:e.DATA_ENCRYPTION_KEY_PREVIOUS||'',
    googleRoutesKey:e.GOOGLE_ROUTES_API_KEY||'',deliveryOrigin:e.DELIVERY_ORIGIN?.trim()||'Av. Mal. Argôlo, 686 - Vila Santa Edwiges, Lorena - SP, 12606-452',
    privacyContact:e.PRIVACY_CONTACT||'',uploadDir:e.UPLOAD_DIR||'/data/uploads',trustProxy:String(e.TRUST_PROXY||'0')==='1',demoDelivery:!production&&e.DEMO_OPERATION_READY==='1'&&!e.GOOGLE_ROUTES_API_KEY
  };
  ambiente.whatsapp=configuracoesDoWhatsApp(e);
  if(production&&ambiente.publicDemo){
    const end=Number(e.END_TIME);
    const demoHost=/^[a-z0-9-]+\.trycloudflare\.com$/.test(ambiente.deployDomain)
      ||(e.KS_DEMO_TEMP==='1'&&/^[a-f0-9]{14,32}\.app\.lhr\.life$/.test(ambiente.deployDomain));
    if(!demoHost||!Number.isSafeInteger(end)||end<=Date.now()||end>Date.now()+86400000)throw new Error('Configuração inválida da demonstração');
    ambiente.demoEndsAt=end;
  }
  if(production)validarAmbienteDeProducao(ambiente);
  return ambiente;
}

export { carregarAmbiente as loadEnv };

function validarAmbienteDeProducao(ambiente, nodeMajor=process.versions.node.split('.')[0]) {
  if(String(nodeMajor)!=='24') throw new Error('A produção exige Node 24');
  if(ambiente.db.user==='root'||String(ambiente.db.password||'').length<16) throw new Error('Credenciais inseguras para o MySQL em execução');
  if(!/^https:\/\//.test(ambiente.appOrigin)||/(^|\.)localhost$|^127\.|^0\.0\.0\.0$|^\[::1\]$/i.test(new URL(ambiente.appOrigin).hostname)) throw new Error('APP_ORIGIN precisa ser uma origem HTTPS real');
  if(!ambiente.deployDomain||new URL(ambiente.appOrigin).hostname.toLowerCase()!==ambiente.deployDomain) throw new Error('DEPLOY_DOMAIN precisa corresponder ao domínio de APP_ORIGIN');
  if(!ambiente.trustProxy) throw new Error('A instalação atrás do Caddy exige TRUST_PROXY=1');
  if(String(ambiente.sessionSecret||'').length<48) throw new Error('SESSION_SECRET é curto demais');
  if(!isBase64Key32(ambiente.dataKey)) throw new Error('DATA_ENCRYPTION_KEY precisa codificar exatamente 32 bytes em base64');
  if(ambiente.previousDataKey&&!isBase64Key32(ambiente.previousDataKey)) throw new Error('DATA_ENCRYPTION_KEY_PREVIOUS precisa codificar exatamente 32 bytes em base64');
  if(ambiente.sessionSecret===ambiente.dataKey||ambiente.sessionSecret===ambiente.previousDataKey) throw new Error('SESSION_SECRET precisa ser diferente das chaves de criptografia de dados');
  if(ambiente.previousDataKey&&ambiente.previousDataKey===ambiente.dataKey) throw new Error('As chaves atual e anterior de dados precisam ser diferentes');
  return ambiente;
}

export { validarAmbienteDeProducao as validateProductionEnv };

function normalizarOrigem(valor) {
  const origens=String(valor||'').split(',').map(o=>o.trim()).filter(Boolean);
  if(origens.length===0)throw new Error('APP_ORIGIN precisa ser uma origem válida');
  const normalizadas=origens.map(o=>{
    let u;try{u=new URL(o)}catch{throw new Error('APP_ORIGIN precisa ser uma origem válida')}
    if(u.username||u.password||u.search||u.hash||(u.pathname&&u.pathname!=='/'))throw new Error('APP_ORIGIN precisa conter apenas protocolo, domínio e porta opcional');
    if(!['http:','https:'].includes(u.protocol))throw new Error('APP_ORIGIN precisa usar HTTP ou HTTPS');
    return u.origin;
  });
  return normalizadas.join(',');
}

export { normalizarOrigem as normalizeOrigin };

function origemPublicaDeProducao(valor) {
  try{const u=new URL(normalizarOrigem(valor));const h=u.hostname.toLowerCase();if(u.protocol!=='https:')return false;if(h==='localhost'||h.endsWith('.localhost')||h.endsWith('.test')||h.endsWith('.invalid')||h.endsWith('.example')||h.endsWith('.local'))return false;if(h==='0.0.0.0'||h==='::1')return false;if(/^127\./.test(h)||/^10\./.test(h)||/^192\.168\./.test(h)||/^169\.254\./.test(h))return false;const m=h.match(/^172\.(\d+)\./);if(m&&Number(m[1])>=16&&Number(m[1])<=31)return false;return h.includes('.')||/^\d+\.\d+\.\d+\.\d+$/.test(h)}catch{return false}
}

export { origemPublicaDeProducao as isPublicProductionOrigin };
function isBase64Key32(valor){try{return typeof valor==='string'&&/^[A-Za-z0-9+/]+={0,2}$/.test(valor)&&Buffer.from(valor,'base64').length===32;}catch{return false}}
export function keyFingerprint(valor){return valor?crypto.createHash('sha256').update(valor).digest('hex').slice(0,16):null;}
