import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {loadEnv as carregarAmbiente} from '../src/config/env.js';
import {randomToken as gerarTokenAleatorio,hashPin as gerarHashDoPin,verifyPin as verificarPin,validateNewPin as validarNovoPin,encryptJson as cifrarJson,decryptJson as decifrarJson} from '../src/core/security.js';
import {requestContext as contextoDaRequisicao,requestPolicy as regrasDaRequisicao,publicBudget as limiteDeUsoPublico,protectServer as configurarLimitesDoServidor} from '../src/middleware/http.js';
import {readSessionToken as lerTokenDaSessao,setSessionCookie as definirCookieDaSessao,clearSessionCookie as limparCookieDaSessao} from '../src/middleware/auth.js';
import {endVisitIfSettled as encerrarVisitaLiquidada} from '../src/services/tableService.js';

const proximo=()=>{};
function capture(){
 const cabecalhos={};
 return {headers: cabecalhos,setHeader:(chave,valor)=>{cabecalhos[chave]=valor}};
}
test('API nunca armazena respostas e não aceita identificadores de requisição com quebras',()=>{
 const resposta=capture(),requisicao={headers:{'x-request-id':'a\nb'}};
 contextoDaRequisicao(requisicao,resposta,proximo);
 assert.equal(resposta.headers['Cache-Control'],'no-store');
 assert.equal(resposta.headers['Referrer-Policy'],'no-referrer');
 assert.equal(resposta.headers['X-Frame-Options'],'DENY');
 assert.match(resposta.headers['Content-Security-Policy'],/frame-ancestors 'none'/);
 assert.match(requisicao.requestId,/^[a-f0-9-]{36}$/);
 const servidor=configurarLimitesDoServidor({});
 assert.ok(servidor.headersTimeout>0&&servidor.headersTimeout<=servidor.requestTimeout);
 assert.ok(servidor.maxHeadersCount>0&&servidor.maxRequestsPerSocket>0);
});
test('política HTTP rejeita corpos e origens incompatíveis',()=>{
 const apply=(cabecalhos,metodo='POST')=>regrasDaRequisicao({path:'/api/public/orders',headers: cabecalhos,method: metodo},{},proximo);
 assert.throws(()=>apply({'content-encoding':'gzip'}),{status:415});
 assert.throws(()=>apply({'content-length':'65537'}),{status:413});
 assert.throws(()=>apply({'content-length':'25'},'GET'),{status:400});
 assert.doesNotThrow(()=>apply({'sec-fetch-site':'same-origin'}));
 // Em desenvolvimento (local/túnel) origens cruzadas não são barradas; o bloqueio de origem cruzada vale em produção.
 assert.doesNotThrow(()=>apply({'sec-fetch-site':'cross-site'}));
 const ambienteAnterior=process.env.NODE_ENV;
 process.env.NODE_ENV='production';
 try{
  assert.throws(()=>apply({'sec-fetch-site':'cross-site'}),{status:403});
 }finally{
  if(ambienteAnterior===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=ambienteAnterior;
 }
});
test('limite de escritas por visita preserva outras mesas do mesmo endereço',()=>{
 const resposta=capture(),cabecalhos={'x-table-session':gerarTokenAleatorio()};
 const enviar=()=>limiteDeUsoPublico({path:'/call',ip:'192.0.2.2',method:'POST',headers: cabecalhos},resposta,proximo);
 for(let i=0;i<12;i++)enviar();
 assert.throws(enviar,{status:429});
 assert.ok(Number(resposta.headers['Retry-After'])>0);
 cabecalhos['x-table-session']=gerarTokenAleatorio();
 assert.doesNotThrow(enviar);
 delete cabecalhos['x-table-session'];
 assert.throws(enviar,{status:404});
});
test('cookie da equipe fica restrito ao host HTTPS e é removido ao sair',()=>{
 const resposta=capture(),ambiente={nodeEnv:'production'},token=gerarTokenAleatorio();
 definirCookieDaSessao(resposta,ambiente,token,60);
 const cookie=resposta.headers['Set-Cookie'];
 assert.match(cookie,/^__Host-ks_session=/);
 for(const attr of ['Path=/','HttpOnly','SameSite=Strict','Secure'])assert.ok(cookie.split('; ').includes(attr));
 assert.doesNotMatch(cookie,/Domain=/i);
 assert.equal(lerTokenDaSessao({headers:{cookie}},ambiente),token);
 assert.equal(lerTokenDaSessao({headers:{cookie:'__Host-ks_session=curto'}},ambiente),null);
 limparCookieDaSessao(resposta,ambiente);
 assert.match(resposta.headers['Set-Cookie'],/Max-Age=0/);
});
test('cadastro em produção recusa o PIN local, sequências e repetições',async()=>{
 const ambiente={nodeEnv:'production',deployDomain:'pedido.example.org'};
 for(const pin of ['123456','765432','121212','000000'])assert.throws(()=>validarNovoPin(pin,ambiente),{code:'WEAK_PIN'});
 const pin='71369542';
 validarNovoPin(pin,ambiente);
 const encoded=await gerarHashDoPin(pin);
 assert.equal(await verificarPin(pin,encoded),true);
 assert.equal(await verificarPin(pin,encoded.replace('16384','32768')),false);
 assert.equal(await verificarPin(pin,encoded+'$'),false);
});
test('conteúdo cifrado exige autenticação completa e suporta troca de chave',()=>{
 const anterior=randomBytes(32).toString('base64'),atual=randomBytes(32).toString('base64');
 const segredo=cifrarJson({id:7},anterior);
 assert.deepEqual(decifrarJson(segredo,atual,anterior),{id:7});
 const partes=segredo.split('.');
 partes[2]=partes[2].slice(0,16);
 assert.throws(()=>decifrarJson(partes.join('.'),atual,anterior));
});
test('produção exige QR e rejeita demonstração vencida',()=>{
 const input={NODE_ENV:'production',DEPLOY_DOMAIN:'pedido.example.org',APP_ORIGIN:'https://pedido.example.org',
   DB_PASSWORD:gerarTokenAleatorio(),TRUST_PROXY:'1',SESSION_SECRET:gerarTokenAleatorio(48),
   DATA_ENCRYPTION_KEY:randomBytes(32).toString('base64'),ALLOW_LOCAL_TABLE_PICKER:'1'};
 assert.equal(carregarAmbiente({...input,DEMO_OPERATION_READY:"1"}).demoDelivery,false);
 const host='123456789abcde.app.lhr.life';
 const temporary={...input,DEPLOY_DOMAIN:host,APP_ORIGIN:'https://'+host,END_TIME:String(Date.now()+60000),KS_PUBLIC_DEMO:'1',KS_DEMO_TEMP:'1'};
 assert.equal(carregarAmbiente(temporary).demoEndsAt,Number(temporary.END_TIME));
 assert.throws(()=>carregarAmbiente({...temporary,KS_DEMO_TEMP:'0'}),/demo/);
 assert.throws(()=>carregarAmbiente({...temporary,DEPLOY_DOMAIN:'admin.localhost.run',APP_ORIGIN:'https://admin.localhost.run'}),/demo/);
 assert.throws(()=>carregarAmbiente({...input,KS_PUBLIC_DEMO:'1',DEPLOY_DOMAIN:'teste.trycloudflare.com',
   APP_ORIGIN:'https://teste.trycloudflare.com',END_TIME:String(Date.now()-1000)}),/demo/);
});
test('mesas unidas ficam acessíveis até o último pedido pendente ser encerrado',async()=>{
 const fechado=[];
 let pendente=true;
 const db={
  execute:async sql=>sql.includes('WHERE group_id')?[[{id:1},{id:2}]]:[[{id:2,group_id:7}]],
  query:async(sql,[ids])=>{
   assert.deepEqual(ids,[1,2]);
   if(sql.startsWith('SELECT'))return [pendente?[{id:8}]:[]];
  if(sql.startsWith('UPDATE table_visits'))return [];
  if(sql.startsWith('DELETE FROM table_admissions'))return [1];
  assert.match(sql,/^DELETE FROM table_sessions/);
   fechado.push(...ids);
  }
 };
 await encerrarVisitaLiquidada(db,2);
 assert.deepEqual(fechado,[]);
 pendente=false;
 await encerrarVisitaLiquidada(db,2);
 assert.deepEqual(fechado,[1,2]);
});
