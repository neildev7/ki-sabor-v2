import {test} from 'node:test';
import assert from 'node:assert/strict';
import api from '../src/services/api.js';

const cashier={id:1,role:'CASHIER'};
const forbidden=()=>Response.json({error:'FORBIDDEN',message:'Origem não permitida.'},{status:403});
const pedido={tableNumber:20,items:[]};
const cabecalhos={'X-KS-Register':'UPPER','X-KS-Shift':'7','Idempotency-Key':'order-1'};

async function setup(t,secondUser,enviar){
  api.clearCsrf();
  let reads=0;
  const posts=[];
  t.mock.method(globalThis,'fetch',async (url,opcoes)=>{
    if(url==='/api/auth/session'){
      reads++;
      return Response.json({user:reads===1?cashier:secondUser,csrfToken:'csrf-'+reads});
    }
    assert.equal(url,'/api/staff/pdv/assisted');
    posts.push(opcoes);
    return enviar(posts.length);
  });
  await api.get('/auth/session');
  return posts;
}
function enviarFormulario(){
  return api.post('/staff/pdv/assisted',pedido,{headers: cabecalhos});
}

test('a outra aba renovou a sessão do mesmo operador',async t=>{
  const posts=await setup(t,cashier,n=>n===1?forbidden():Response.json({ok:true}));
  assert.equal((await enviarFormulario()).data.ok,true);
  assert.equal(posts.length,2);
  assert.equal(posts[1].headers['X-CSRF-Token'],'csrf-2');
  for(const [nome,valor] of Object.entries(cabecalhos))assert.equal(posts[1].headers[nome],valor);
  assert.equal(posts[1].body,posts[0].body);
});

test('troca de operador impede a nova tentativa',async t=>{
  const posts=await setup(t,{...cashier,id:2},forbidden);
  await assert.rejects(enviarFormulario(),{status:403});
  assert.equal(posts.length,1);
});

test('recusa persistente permite apenas uma revalidação',async t=>{
  const posts=await setup(t,cashier,forbidden);
  await assert.rejects(enviarFormulario(),{status:403});
  assert.equal(posts.length,2);
});

test('não reenvia após falha de conexão',async t=>{
  const posts=await setup(t,cashier,()=>{throw new Error('offline')});
  await assert.rejects(enviarFormulario(),/offline/);
  assert.equal(posts.length,1);
});
