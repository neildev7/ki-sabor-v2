import test from 'node:test';
import assert from 'node:assert/strict';
import {canRunStation,registerOf,checkShift,assertOrderDesk,frontDeskOnly} from '../src/core/register.js';
import {courierRoute} from '../src/core/courierRoute.js';

test('Caixa opera bebidas, cozinha e pizza continuam separadas',()=>{
  for(const role of ['KITCHEN','PIZZAIOLO','BAR','MANAGER','CASHIER','WAITER','COURIER']){
    for(const station of ['KITCHEN','PIZZAIOLO','BAR']){
      assert.equal(canRunStation(role,station),role==='MANAGER'||role===station||(role==='CASHIER'&&station==='BAR'));
    }
  }
});
test('O posto é explícito, pedidos não misturam salões e a frente cuida dos motoboys',()=>{
  const req=code=>({headers:{'x-ks-register':code},user:{role:'CASHIER'}});
  for(const code of [undefined,'LEGACY',''])assert.throws(()=>registerOf(req(code)),{code:'REGISTER_REQUIRED'});
  for(const code of ['UPPER','LOWER','FRONT'])assert.equal(registerOf(req(code)),code);
  assert.throws(()=>frontDeskOnly(req('UPPER'),{},()=>{}),{code:'WRONG_REGISTER'});
  let allowed=false;
  frontDeskOnly(req('FRONT'),{},()=>{allowed=true});
  assert.ok(allowed);
  const up={table_id:21,floor:'UPPER'},down={table_id:1,floor:'LOWER'},pickup={table_id:null};
  assertOrderDesk([pickup],'FRONT');
  assertOrderDesk([up],'UPPER');
  assert.throws(()=>assertOrderDesk([up,down],'UPPER'),{code:'WRONG_REGISTER'});
  assert.throws(()=>assertOrderDesk([pickup],'LOWER'),{code:'WRONG_REGISTER'});
  assert.throws(()=>checkShift({id:99},'98'),{code:'SHIFT_CHANGED'});
  assert.throws(()=>checkShift(null,'98'),{code:'CASH_SHIFT_REQUIRED'});
});

test('Google Routes usa as paradas em ordem, sem enviar dados de contato ou referências',async()=>{
  const env={googleRoutesKey:'mock',deliveryOrigin:'Origem'};
  const stops=[1,2,3].map(number=>({number,street:'Rua A',city:'Lorena',reference:'privado',phone:'privado'}));
  let calls=0;
  const request=async(url,options)=>{
    calls++;
    const data=JSON.parse(options.body);
    assert.equal(data.travelMode,'TWO_WHEELER');
    assert.equal(data.intermediates.length,2);
    assert.match(data.intermediates[0].address,/Rua A, 1/);
    assert.match(data.destination.address,/Rua A, 3/);
    assert.ok(!options.body.includes('privado'));
    return {ok:true,json:async()=>({routes:[{distanceMeters:3010,duration:'410.5s'}]})};
  };
  assert.deepEqual(await courierRoute({},stops,request),{available:false});
  assert.deepEqual(await courierRoute(env,stops,request),{available:true,distanceMeters:3010,durationSeconds:411});
  assert.equal(calls,1);
  assert.deepEqual(await courierRoute(env,stops,async()=>({ok:false})),{available:false});
});
