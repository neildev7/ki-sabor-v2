import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHmac} from 'node:crypto';
import express from 'express';
import {whatsappSettings} from '../src/config/whatsapp.js';
import {streetAtCep,serviceCity} from '../src/core/serviceArea.js';
import {deliveryRegionKey,assertSameDeliveryRegion} from '../src/core/deliveryBatch.js';
import {respondToWhatsApp} from '../src/services/whatsappConversation.js';
import {interpretOrder} from '../src/services/whatsappProviders.js';
import {whatsappRouter} from '../src/routes/whatsapp.js';

const env={appOrigin:'https://ki-sabor.example',whatsapp:{phoneId:'123456',verifyToken:'verify-for-automated-testing',appSecret:'secret-for-automated-testing'}};
const contact={name:'Cliente de teste',phone:'5512999991234',env};
const catalog={products:[{id:1,name:'Calabresa',station:'PIZZAIOLO'}],sizes:[{code:'M',name:'Média',slices_count:6}],crusts:[]};
const item={flavorIds:[1],sizeCode:'M',quantity:1,crustId:null,sliceCounts:null,notes:''};

test('configuração opt-in e bloqueio de demonstração',()=>{
  assert.equal(whatsappSettings({}).enabled,false);
  assert.throws(()=>whatsappSettings({WHATSAPP_ENABLED:'1'}),/incompleta/);
  assert.throws(()=>whatsappSettings({WHATSAPP_ENABLED:'1',KS_PUBLIC_DEMO:'1'}),/demonstração/);
});

test('área de serviço inclui Lorena e Canas e não mistura bairros iguais de municípios diferentes',()=>{
  assert.equal(serviceCity({localidade:'Canas',uf:'SP'}),'Canas');
  assert.equal(serviceCity({localidade:'Lorena',uf:'SP'}),'Lorena');
  assert.throws(()=>serviceCity({localidade:'Cachoeira Paulista',uf:'SP'}),{code:'DELIVERY_CITY'});
  assert.throws(()=>serviceCity({localidade:'Canas',uf:'MG'}),{code:'DELIVERY_CITY'});
  assert.equal(streetAtCep({logradouro:'Rua Oficial'},'Outra rua'),'Rua Oficial');
  assert.equal(streetAtCep({logradouro:''},'Rua das Flores'),'Rua das Flores');
  assert.throws(()=>streetAtCep({},''),{code:'DELIVERY_STREET_REQUIRED'});
  assert.equal(deliveryRegionKey({city:'Canas'}),'CANAS');
  assert.throws(()=>assertSameDeliveryRegion([{city:'Canas',neighborhood:'Centro'},{city:'Lorena',neighborhood:'Centro'}]));
});

test('webhook aceita somente assinatura válida e eventos do número comercial configurado',async()=>{
  const app=express();
  const seen=[];
  app.use('/hook',whatsappRouter(env,async events=>seen.push(...events)));
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  const url='http://127.0.0.1:'+server.address().port+'/hook';
  try{
    const query=new URLSearchParams({'hub.mode':'subscribe','hub.verify_token':env.whatsapp.verifyToken,'hub.challenge':'987654'});
    assert.equal(await (await fetch(url+'?'+query)).text(),'987654');
    const message={id:'wamid.test-message1',from:contact.phone,timestamp:String(Math.floor(Date.now()/1000)),type:'text',text:{body:'2'}};
    const change=phone=>({field:'messages',value:{metadata:{phone_number_id:phone},messages:[message]}});
    const body=JSON.stringify({object:'whatsapp_business_account',entry:[{changes:[change('other'),change(env.whatsapp.phoneId)]}]});
    const signature='sha256='+createHmac('sha256',env.whatsapp.appSecret).update(body).digest('hex');
    const send=value=>fetch(url,{method:'POST',body,headers:{'Content-Type':'application/json','X-Hub-Signature-256':value}});
    assert.equal((await send('invalid')).status,403);
    assert.equal(seen.length,0);
    assert.equal((await send(signature)).status,200);
    assert.equal(seen.length,1);
    assert.equal(seen[0].text,'2');
  }finally{server.close();}
});

test('conversa valida CEP e exige o código da revisão antes de criar pedido',async()=>{
  const writes=[];
  let interpretations=0;
  const deps={
    cepLookup:async cep=>{assert.equal(cep,'12615-000');return {city:'Canas'};},
    catalog:async()=>catalog,
    interpret:async()=>{interpretations++;return {intent:'order',items:[item]};},
    build:async()=>({items:[{flavors:[catalog.products[0]],sizeCode:'M',quantity:1,totalCents:4300}]}),
    pickup:async data=>{writes.push(data);return {orderId:22,totalCents:4300};},
  };
  const send=(text,state)=>respondToWhatsApp({...contact,text,state},deps);
  assert.match((await send('uma calabresa')).reply,/Digite 1/);
  const mode=await send('2');
  const location=await send('12615-000',mode.state);
  assert.equal(interpretations,0);
  const draft=await send('uma pizza média de calabresa',location.state);
  assert.match(draft.reply,/43,00/);
  await send('CONFIRMAR 000000',draft.state);
  assert.equal(writes.length,0);
  const confirmed=await send('CONFIRMAR '+draft.state.pending.code,draft.state);
  assert.match(confirmed.reply,/#22/);
  assert.deepEqual(confirmed.state,{});
  assert.equal(writes[0].entrySource,'WHATSAPP');
  assert.equal(writes[0].payload.customerPhone,'12999991234');
  assert.equal(writes[0].idempotencyKey,draft.state.pending.key);
});

test('interpretação usa resposta estruturada e não solicita armazenamento do provedor',async()=>{
  const reply=await interpretOrder({aiKey:'test',model:'gpt-4.1-mini'},catalog,'calabresa',async (url,options)=>{
    assert.equal(url,'https://api.openai.com/v1/responses');
    const body=JSON.parse(options.body);
    assert.equal(body.store,false);
    assert.equal(body.text.format.strict,true);
    assert.equal(JSON.parse(body.input).text,'calabresa');
    return {ok:true,json:async()=>({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({intent:'order',items:[item]})}]}]})};
  });
  assert.deepEqual(reply.items,[item]);
});
