import {test} from 'node:test';
import assert from 'node:assert/strict';
import api from '../src/services/api.js';

const cashier={id:1,role:'CASHIER'};
const forbidden=()=>Response.json({error:'FORBIDDEN',message:'Origem não permitida.'},{status:403});
const order={tableNumber:20,items:[]};
const headers={'X-KS-Register':'UPPER','X-KS-Shift':'7','Idempotency-Key':'order-1'};

async function setup(t,secondUser,send){
  api.clearCsrf();
  let reads=0;
  const posts=[];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    if(url==='/api/auth/session'){
      reads++;
      return Response.json({user:reads===1?cashier:secondUser,csrfToken:'csrf-'+reads});
    }
    assert.equal(url,'/api/staff/pdv/assisted');
    posts.push(options);
    return send(posts.length);
  });
  await api.get('/auth/session');
  return posts;
}
function submit(){
  return api.post('/staff/pdv/assisted',order,{headers});
}

test('a outra aba renovou a sessão do mesmo operador',async t=>{
  const posts=await setup(t,cashier,n=>n===1?forbidden():Response.json({ok:true}));
  assert.equal((await submit()).data.ok,true);
  assert.equal(posts.length,2);
  assert.equal(posts[1].headers['X-CSRF-Token'],'csrf-2');
  for(const [name,value] of Object.entries(headers))assert.equal(posts[1].headers[name],value);
  assert.equal(posts[1].body,posts[0].body);
});

test('troca de operador impede a nova tentativa',async t=>{
  const posts=await setup(t,{...cashier,id:2},forbidden);
  await assert.rejects(submit(),{status:403});
  assert.equal(posts.length,1);
});

test('recusa persistente permite apenas uma revalidação',async t=>{
  const posts=await setup(t,cashier,forbidden);
  await assert.rejects(submit(),{status:403});
  assert.equal(posts.length,2);
});

test('não reenvia após falha de conexão',async t=>{
  const posts=await setup(t,cashier,()=>{throw new Error('offline')});
  await assert.rejects(submit(),/offline/);
  assert.equal(posts.length,1);
});
