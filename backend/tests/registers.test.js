import test from 'node:test';
import assert from 'node:assert/strict';
import {canRunStation as podeOperarEstacao,registerOf as postoDaRequisicao,checkShift as conferirTurno,assertOrderDesk as validarPostoDoPedido,frontDeskOnly as somenteCaixaDaFrente} from '../src/core/register.js';
import {courierRoute as rotaDoMotoboy} from '../src/core/courierRoute.js';

test('Caixa opera bebidas, cozinha e pizza continuam separadas',()=>{
  for(const papel of ['KITCHEN','PIZZAIOLO','BAR','MANAGER','CASHIER','WAITER','COURIER']){
    for(const estacao of ['KITCHEN','PIZZAIOLO','BAR']){
      assert.equal(podeOperarEstacao(papel,estacao),papel==='MANAGER'||papel===estacao||(papel==='CASHIER'&&estacao==='BAR'));
    }
  }
});
test('O posto é explícito, pedidos não misturam salões e a frente cuida dos motoboys',()=>{
  const requisicao=codigo=>({headers:{'x-ks-register':codigo},user:{role:'CASHIER'}});
  for(const codigo of [undefined,'LEGACY',''])assert.throws(()=>postoDaRequisicao(requisicao(codigo)),{code:'REGISTER_REQUIRED'});
  for(const codigo of ['UPPER','LOWER','FRONT'])assert.equal(postoDaRequisicao(requisicao(codigo)),codigo);
  assert.throws(()=>somenteCaixaDaFrente(requisicao('UPPER'),{},()=>{}),{code:'WRONG_REGISTER'});
  let permitido=false;
  somenteCaixaDaFrente(requisicao('FRONT'),{},()=>{permitido=true});
  assert.ok(permitido);
  const up={table_id:21,floor:'UPPER'},down={table_id:1,floor:'LOWER'},pickup={table_id:null};
  validarPostoDoPedido([pickup],'FRONT');
  validarPostoDoPedido([up],'UPPER');
  assert.throws(()=>validarPostoDoPedido([up,down],'UPPER'),{code:'WRONG_REGISTER'});
  assert.throws(()=>validarPostoDoPedido([pickup],'LOWER'),{code:'WRONG_REGISTER'});
  assert.throws(()=>conferirTurno({id:99},'98'),{code:'SHIFT_CHANGED'});
  assert.throws(()=>conferirTurno(null,'98'),{code:'CASH_SHIFT_REQUIRED'});
});

test('Google Routes usa as paradas em ordem, sem enviar dados de contato ou referências',async()=>{
  const ambiente={googleRoutesKey:'mock',deliveryOrigin:'Origem'};
  const paradas=[1,2,3].map(numero=>({number: numero,street:'Rua A',city:'Lorena',reference:'privado',phone:'privado'}));
  let chamadas=0;
  const solicitar=async(url,opcoes)=>{
    chamadas++;
    const dados=JSON.parse(opcoes.body);
    assert.equal(dados.travelMode,'TWO_WHEELER');
    assert.equal(dados.intermediates.length,2);
    assert.match(dados.intermediates[0].address,/Rua A, 1/);
    assert.match(dados.destination.address,/Rua A, 3/);
    assert.ok(!opcoes.body.includes('privado'));
    return {ok:true,json:async()=>({routes:[{distanceMeters:3010,duration:'410.5s'}]})};
  };
  assert.deepEqual(await rotaDoMotoboy({},paradas,solicitar),{available:false});
  assert.deepEqual(await rotaDoMotoboy(ambiente,paradas,solicitar),{available:true,distanceMeters:3010,durationSeconds:411});
  assert.equal(chamadas,1);
  assert.deepEqual(await rotaDoMotoboy(ambiente,paradas,async()=>({ok:false})),{available:false});
});
