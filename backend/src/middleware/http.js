import crypto from 'node:crypto';
import { asPublicError, fail } from '../core/errors.js';
import { MemoryLimiter } from '../core/rateLimiter.js';
const globalLimiter=new MemoryLimiter({windowMs:60_000,limit:1200,maxKeys:10000});
const userLimiter=new MemoryLimiter({windowMs:60_000,limit:300,maxKeys:10000});
export function normalizeRequestId(value,fallback=crypto.randomUUID()){
  const raw=Array.isArray(value)?value[0]:value;
  return typeof raw==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/.test(raw)?raw:fallback;
}
export function requestContext(req,res,next){
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  req.requestId=normalizeRequestId(req.headers['x-request-id']);res.setHeader('X-Request-Id',req.requestId);
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
  next();
}
export function globalRateLimit(req,res,next){const hit=globalLimiter.hit(req.ip);if(!hit.allowed)return next(Object.assign(new Error(),{status:429,code:'RATE_LIMITED'}));next();}
export function userRateLimit(req,res,next){const key=req.user?.id?`user:${req.user.id}`:`ip:${req.ip}`;const hit=userLimiter.hit(key);if(!hit.allowed)return next(Object.assign(new Error(),{status:429,code:'RATE_LIMITED'}));next();}
export function sameOrigin(origin){return function(req,res,next){if(['GET','HEAD','OPTIONS'].includes(req.method))return next();if(req.headers.origin!==origin)return next(Object.assign(new Error(),{status:403,code:'FORBIDDEN'}));next();};}
export function parserError(err){
  if(err?.status===400&&(err instanceof URIError||['request.aborted','request.size.invalid'].includes(err.type)))return {status:400,code:'INVALID_INPUT'};
  if(err?.status===413||err?.type==='entity.too.large')return {status:413,code:'PAYLOAD_TOO_LARGE'};
  if(err?.type==='entity.parse.failed'&&err instanceof SyntaxError)return {status:400,code:'INVALID_JSON'};
  if(err?.status===415||['charset.unsupported','encoding.unsupported'].includes(err?.type))return {status:415,code:'UNSUPPORTED_BODY'};
  return null;
}
export function errorHandler(err,req,res,next){
  if(res.headersSent)return next(err);
  const parsed=parserError(err);
  if(parsed){try{fail(parsed.code,parsed.status)}catch(e){const out=asPublicError(e);return res.status(out.status).json({...out.body,requestId:req.requestId});}}
  if(err?.code==='RATE_LIMITED') return res.status(429).json({error:'RATE_LIMITED',message:'Muitas tentativas. Aguarde um pouco e tente novamente.',requestId:req.requestId});
  if(err?.code==='FORBIDDEN'&&err?.status===403)return res.status(403).json({error:'FORBIDDEN',message:'Origem não permitida.',requestId:req.requestId});
  const out=asPublicError(err);
  if(out.status===500){
    const meta={requestId:req.requestId,method:req.method,route:req.route?.path||'api',code:err?.code||'UNHANDLED',errno:err?.errno};
    console.error('[api] Falha interna',meta);
  }
  res.status(out.status).json({...out.body,requestId:req.requestId});
}

export function numericParams(router,names=['id','number']){for(const name of names)router.param(name,(req,res,next,value)=>{if(!/^[1-9]\d*$/.test(String(value))||!Number.isSafeInteger(Number(value)))fail('INVALID_INPUT',400);next();});return router;}
const ipWriteLimiter=new MemoryLimiter({windowMs:60_000,limit:120,maxKeys:10000});
const guestLimiter=new MemoryLimiter({windowMs:60_000,limit:12,maxKeys:10000});
const qrLimiter=new MemoryLimiter({windowMs:60_000,limit:60,maxKeys:10000});
const publicOrderLimiter=new MemoryLimiter({windowMs:60_000,limit:35,maxKeys:10000});
const limited=(res,hit)=>{
 if(hit.allowed)return;
 res.setHeader('Retry-After',String(Math.max(1,Math.ceil((hit.resetAt-Date.now())/1000))));
 fail('RATE_LIMITED',429);
};
export function publicBudget(req,res,next){
 if(req.method!=='POST')return next();
 const path=req.path.toLowerCase().replace(/\/+$/,'');
 if(path==='/track')return next();
 limited(res,ipWriteLimiter.hit(req.ip));
 if(path.startsWith('/table/session'))limited(res,qrLimiter.hit(req.ip));
 if(path.startsWith('/orders'))limited(res,publicOrderLimiter.hit(req.ip));
 if(['/call','/orders','/table/service'].includes(path)){
   const session=req.headers['x-table-session'];
   if(!session||session.length>100)fail('TABLE_NOT_FOUND',404);
   const key=crypto.createHash('sha256').update(session).digest('hex');
   limited(res,guestLimiter.hit(path+':'+key));
 }
 next();
}
export function requestPolicy(req,res,next){
 if(req.headers['sec-fetch-site']==='cross-site')fail('FORBIDDEN',403);
 if(req.headers['content-encoding']&&req.headers['content-encoding'].toLowerCase()!=='identity')fail('UNSUPPORTED_BODY',415);
 if(!['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS'].includes(req.method))fail('INVALID_INPUT',405);
 if(['GET','HEAD','OPTIONS'].includes(req.method)&&(req.headers['transfer-encoding']||Number(req.headers['content-length'])>0))fail('INVALID_INPUT',400);
 if(/^\/api\/(auth|public)\//i.test(req.path)&&Number(req.headers['content-length'])>65536)fail('PAYLOAD_TOO_LARGE',413);
 next();
}
export function protectServer(server){
 server.headersTimeout=15000;
 server.requestTimeout=30000;
 server.keepAliveTimeout=5000;
 server.maxRequestsPerSocket=500;
 server.maxHeadersCount=80;
 return server;
}
