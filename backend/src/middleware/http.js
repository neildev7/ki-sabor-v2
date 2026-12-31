import crypto from 'node:crypto';
import { asPublicError as formatarErroPublico, fail as falhar } from '../core/errors.js';
import { MemoryLimiter as LimitadorEmMemoria } from '../core/rateLimiter.js';
import { loadEnv as carregarAmbiente } from '../config/env.js';
const ambiente=carregarAmbiente();
const globalLimiter=new LimitadorEmMemoria({windowMs:60_000,limit:1200,maxKeys:10000});
const userLimiter=new LimitadorEmMemoria({windowMs:60_000,limit:300,maxKeys:10000});

function normalizarIdDaRequisicao(valor, alternativa=crypto.randomUUID()) {
  const bruto=Array.isArray(valor)?valor[0]:valor;
  return typeof bruto==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/.test(bruto)?bruto:alternativa;
}

export { normalizarIdDaRequisicao as normalizeRequestId };

function contextoDaRequisicao(requisicao, resposta, proximo) {
  resposta.setHeader('X-Frame-Options','DENY');
  resposta.setHeader('Cross-Origin-Resource-Policy','same-origin');
  resposta.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  resposta.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  requisicao.requestId=normalizarIdDaRequisicao(requisicao.headers['x-request-id']);resposta.setHeader('X-Request-Id',requisicao.requestId);
  resposta.setHeader('Cache-Control','no-store');resposta.setHeader('X-Content-Type-Options','nosniff');resposta.setHeader('Referrer-Policy','no-referrer');
  proximo();
}

export { contextoDaRequisicao as requestContext };
function limiteGlobalDeRequisicoes(requisicao, resposta, proximo) {const hit=globalLimiter.hit(requisicao.ip);if(!hit.allowed)return proximo(Object.assign(new Error(),{status:429,code:'RATE_LIMITED'}));proximo();}
export { limiteGlobalDeRequisicoes as globalRateLimit };
function limitePorUsuario(requisicao, resposta, proximo) {const chave=requisicao.user?.id?`user:${requisicao.user.id}`:`ip:${requisicao.ip}`;const hit=userLimiter.hit(chave);if(!hit.allowed)return proximo(Object.assign(new Error(),{status:429,code:'RATE_LIMITED'}));proximo();}
export { limitePorUsuario as userRateLimit };
function validarMesmaOrigem(origem,permitirHostLocal=false) {
  const origensPermitidas=String(origem).split(',').map(o=>o.trim()).filter(Boolean);
  return function(requisicao,resposta,proximo){
    if(['GET','HEAD','OPTIONS'].includes(requisicao.method))return proximo();
    const origemDaRequisicao=requisicao.headers.origin;
    if(!origemDaRequisicao)return proximo();
    const hostDaRequisicao=`${requisicao.protocol}://${requisicao.get('host')}`;
    const origemValida=
      origensPermitidas.includes(origemDaRequisicao)||
      (permitirHostLocal&&origemDaRequisicao===hostDaRequisicao)||
      (permitirHostLocal&&ambiente.nodeEnv!=='production');
    if(!origemValida)return proximo(Object.assign(new Error(),{status:403,code:'FORBIDDEN'}));
    proximo();
  };
}
export { validarMesmaOrigem as sameOrigin };

function erroDoLeitor(falha) {
  if(falha?.status===400&&(falha instanceof URIError||['request.aborted','request.size.invalid'].includes(falha.type)))return {status:400,code:'INVALID_INPUT'};
  if(falha?.status===413||falha?.type==='entity.too.large')return {status:413,code:'PAYLOAD_TOO_LARGE'};
  if(falha?.type==='entity.parse.failed'&&falha instanceof SyntaxError)return {status:400,code:'INVALID_JSON'};
  if(falha?.status===415||['charset.unsupported','encoding.unsupported'].includes(falha?.type))return {status:415,code:'UNSUPPORTED_BODY'};
  return null;
}

export { erroDoLeitor as parserError };

function tratarErro(falha, requisicao, resposta, proximo) {
  if(resposta.headersSent)return proximo(falha);
  const parsed=erroDoLeitor(falha);
  if(parsed){try{falhar(parsed.code,parsed.status)}catch(e){const saida=formatarErroPublico(e);return resposta.status(saida.status).json({...saida.body,requestId:requisicao.requestId});}}
  if(falha?.code==='RATE_LIMITED') return resposta.status(429).json({error:'RATE_LIMITED',message:'Muitas tentativas. Aguarde um pouco e tente novamente.',requestId:requisicao.requestId});
  if(falha?.code==='FORBIDDEN'&&falha?.status===403)return resposta.status(403).json({error:'FORBIDDEN',message:'Origem não permitida.',requestId:requisicao.requestId});
  const saida=formatarErroPublico(falha);
  if(saida.status===500){
    const meta={requestId:requisicao.requestId,method:requisicao.method,route:requisicao.route?.path||'api',code:falha?.code||'UNHANDLED',errno:falha?.errno};
    console.error('[api] Falha interna',meta);
  }
  resposta.status(saida.status).json({...saida.body,requestId:requisicao.requestId});
}

export { tratarErro as errorHandler };
function parametrosNumericos(router, nomes=['id','number']) {for(const nome of nomes)router.param(nome,(requisicao,resposta,proximo,valor)=>{if(!/^[1-9]\d*$/.test(String(valor))||!Number.isSafeInteger(Number(valor)))falhar('INVALID_INPUT',400);proximo();});return router;}
export { parametrosNumericos as numericParams };
const ipWriteLimiter=new LimitadorEmMemoria({windowMs:60_000,limit:120,maxKeys:10000});
const guestLimiter=new LimitadorEmMemoria({windowMs:60_000,limit:12,maxKeys:10000});
const qrLimiter=new LimitadorEmMemoria({windowMs:60_000,limit:60,maxKeys:10000});
const limiteIdentificacao=new LimitadorEmMemoria({windowMs:60_000,limit:12,maxKeys:10000});
const publicOrderLimiter=new LimitadorEmMemoria({windowMs:60_000,limit:35,maxKeys:10000});
const limited=(resposta,hit)=>{
 if(hit.allowed)return;
 resposta.setHeader('Retry-After',String(Math.max(1,Math.ceil((hit.resetAt-Date.now())/1000))));
 falhar('RATE_LIMITED',429);
};

function limiteDeUsoPublico(requisicao, resposta, proximo) {
 if(requisicao.method!=='POST')return proximo();
 const caminho=requisicao.path.toLowerCase().replace(/\/+$/,'');
 if(caminho==='/track')return proximo();
 limited(resposta,ipWriteLimiter.hit(requisicao.ip));
 if(caminho.startsWith('/table/session'))limited(resposta,qrLimiter.hit(requisicao.ip));
 if(caminho==='/dine-in/contact')limited(resposta,limiteIdentificacao.hit(requisicao.ip));
 if(caminho.startsWith('/orders'))limited(resposta,publicOrderLimiter.hit(requisicao.ip));
 if(['/call','/orders','/table/service'].includes(caminho)){
   const sessao=requisicao.headers['x-table-session'];
   if(!sessao||sessao.length>100)falhar('TABLE_NOT_FOUND',404);
   const chave=crypto.createHash('sha256').update(sessao).digest('hex');
   limited(resposta,guestLimiter.hit(caminho+':'+chave));
 }
 proximo();
}

export { limiteDeUsoPublico as publicBudget };

function regrasDaRequisicao(requisicao, resposta, proximo) {
 if(process.env.NODE_ENV==='production'&&requisicao.headers['sec-fetch-site']==='cross-site')falhar('FORBIDDEN',403);
 if(requisicao.headers['content-encoding']&&requisicao.headers['content-encoding'].toLowerCase()!=='identity')falhar('UNSUPPORTED_BODY',415);
 if(!['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS'].includes(requisicao.method))falhar('INVALID_INPUT',405);
 if(['GET','HEAD','OPTIONS'].includes(requisicao.method)&&(requisicao.headers['transfer-encoding']||Number(requisicao.headers['content-length'])>0))falhar('INVALID_INPUT',400);
 if(/^\/api\/(auth|public)\//i.test(requisicao.path)&&Number(requisicao.headers['content-length'])>65536)falhar('PAYLOAD_TOO_LARGE',413);
 proximo();
}

export { regrasDaRequisicao as requestPolicy };

function configurarLimitesDoServidor(servidor) {
 servidor.headersTimeout=15000;
 servidor.requestTimeout=30000;
 servidor.keepAliveTimeout=5000;
 servidor.maxRequestsPerSocket=500;
 servidor.maxHeadersCount=80;
 return servidor;
}

export { configurarLimitesDoServidor as protectServer };
