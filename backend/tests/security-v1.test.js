import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {loadEnv} from '../src/config/env.js';
import {randomToken,hashPin,verifyPin,validateNewPin,encryptJson,decryptJson} from '../src/core/security.js';
import {requestContext,requestPolicy,publicBudget,protectServer} from '../src/middleware/http.js';
import {readSessionToken,setSessionCookie,clearSessionCookie} from '../src/middleware/auth.js';
import {endVisitIfSettled} from '../src/services/tableService.js';

const next=()=>{};
function capture(){
 const headers={};
 return {headers,setHeader:(key,value)=>{headers[key]=value}};
}
test('API nunca armazena respostas e não aceita identificadores de requisição com quebras',()=>{
 const res=capture(),req={headers:{'x-request-id':'a\nb'}};
 requestContext(req,res,next);
 assert.equal(res.headers['Cache-Control'],'no-store');
 assert.equal(res.headers['Referrer-Policy'],'no-referrer');
 assert.equal(res.headers['X-Frame-Options'],'DENY');
 assert.match(res.headers['Content-Security-Policy'],/frame-ancestors 'none'/);
 assert.match(req.requestId,/^[a-f0-9-]{36}$/);
 const server=protectServer({});
 assert.ok(server.headersTimeout>0&&server.headersTimeout<=server.requestTimeout);
 assert.ok(server.maxHeadersCount>0&&server.maxRequestsPerSocket>0);
});
test('política HTTP rejeita corpos e origens incompatíveis',()=>{
 const apply=(headers,method='POST')=>requestPolicy({path:'/api/public/orders',headers,method},{},next);
 assert.throws(()=>apply({'sec-fetch-site':'cross-site'}),{status:403});
 assert.throws(()=>apply({'content-encoding':'gzip'}),{status:415});
 assert.throws(()=>apply({'content-length':'65537'}),{status:413});
 assert.throws(()=>apply({'content-length':'25'},'GET'),{status:400});
 assert.doesNotThrow(()=>apply({'sec-fetch-site':'same-origin'}));
});
test('limite de escritas por visita preserva outras mesas do mesmo endereço',()=>{
 const res=capture(),headers={'x-table-session':randomToken()};
 const send=()=>publicBudget({path:'/call',ip:'192.0.2.2',method:'POST',headers},res,next);
 for(let i=0;i<12;i++)send();
 assert.throws(send,{status:429});
 assert.ok(Number(res.headers['Retry-After'])>0);
 headers['x-table-session']=randomToken();
 assert.doesNotThrow(send);
 delete headers['x-table-session'];
 assert.throws(send,{status:404});
});
test('cookie da equipe fica restrito ao host HTTPS e é removido ao sair',()=>{
 const res=capture(),env={nodeEnv:'production'},token=randomToken();
 setSessionCookie(res,env,token,60);
 const cookie=res.headers['Set-Cookie'];
 assert.match(cookie,/^__Host-ks_session=/);
 for(const attr of ['Path=/','HttpOnly','SameSite=Strict','Secure'])assert.ok(cookie.split('; ').includes(attr));
 assert.doesNotMatch(cookie,/Domain=/i);
 assert.equal(readSessionToken({headers:{cookie}},env),token);
 assert.equal(readSessionToken({headers:{cookie:'__Host-ks_session=curto'}},env),null);
 clearSessionCookie(res,env);
 assert.match(res.headers['Set-Cookie'],/Max-Age=0/);
});
test('cadastro em produção recusa o PIN local, sequências e repetições',async()=>{
 const env={nodeEnv:'production',deployDomain:'pedido.example.org'};
 for(const pin of ['123456','765432','121212','000000'])assert.throws(()=>validateNewPin(pin,env),{code:'WEAK_PIN'});
 const pin='71369542';
 validateNewPin(pin,env);
 const encoded=await hashPin(pin);
 assert.equal(await verifyPin(pin,encoded),true);
 assert.equal(await verifyPin(pin,encoded.replace('16384','32768')),false);
 assert.equal(await verifyPin(pin,encoded+'$'),false);
});
test('conteúdo cifrado exige autenticação completa e suporta troca de chave',()=>{
 const old=randomBytes(32).toString('base64'),current=randomBytes(32).toString('base64');
 const secret=encryptJson({id:7},old);
 assert.deepEqual(decryptJson(secret,current,old),{id:7});
 const parts=secret.split('.');
 parts[2]=parts[2].slice(0,16);
 assert.throws(()=>decryptJson(parts.join('.'),current,old));
});
test('produção exige QR e rejeita demonstração vencida',()=>{
 const input={NODE_ENV:'production',DEPLOY_DOMAIN:'pedido.example.org',APP_ORIGIN:'https://pedido.example.org',
   DB_PASSWORD:randomToken(),TRUST_PROXY:'1',SESSION_SECRET:randomToken(48),
   DATA_ENCRYPTION_KEY:randomBytes(32).toString('base64'),ALLOW_LOCAL_TABLE_PICKER:'1'};
 assert.equal(loadEnv({...input,DEMO_OPERATION_READY:"1"}).demoDelivery,false);
 const host='123456789abcde.app.lhr.life';
 const temporary={...input,DEPLOY_DOMAIN:host,APP_ORIGIN:'https://'+host,END_TIME:String(Date.now()+60000),KS_PUBLIC_DEMO:'1',KS_DEMO_TEMP:'1'};
 assert.equal(loadEnv(temporary).demoEndsAt,Number(temporary.END_TIME));
 assert.throws(()=>loadEnv({...temporary,KS_DEMO_TEMP:'0'}),/demo/);
 assert.throws(()=>loadEnv({...temporary,DEPLOY_DOMAIN:'admin.localhost.run',APP_ORIGIN:'https://admin.localhost.run'}),/demo/);
 assert.throws(()=>loadEnv({...input,KS_PUBLIC_DEMO:'1',DEPLOY_DOMAIN:'teste.trycloudflare.com',
   APP_ORIGIN:'https://teste.trycloudflare.com',END_TIME:String(Date.now()-1000)}),/demo/);
});
test('mesas unidas ficam acessíveis até o último pedido pendente ser encerrado',async()=>{
 const closed=[];
 let pending=true;
 const db={
  execute:async sql=>sql.includes('WHERE group_id')?[[{id:1},{id:2}]]:[[{id:2,group_id:7}]],
  query:async(sql,[ids])=>{
   assert.deepEqual(ids,[1,2]);
   if(sql.startsWith('SELECT'))return [pending?[{id:8}]:[]];
   if(sql.startsWith('DELETE FROM table_admissions'))return [1];
   assert.match(sql,/^DELETE FROM table_sessions/);
   closed.push(...ids);
  }
 };
 await endVisitIfSettled(db,2);
 assert.deepEqual(closed,[]);
 pending=false;
 await endVisitIfSettled(db,2);
 assert.deepEqual(closed,[1,2]);
});
