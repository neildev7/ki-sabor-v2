import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHmac} from 'node:crypto';
import express from 'express';
import {whatsappSettings as configuracoesDoWhatsApp} from '../src/config/whatsapp.js';
import {streetAtCep as ruaDoCep,serviceCity as cidadeAtendida} from '../src/core/serviceArea.js';
import {deliveryRegionKey as chaveDaRegiaoDeEntrega,assertSameDeliveryRegion as exigirMesmaRegiaoDeEntrega} from '../src/core/deliveryBatch.js';
import {respondToWhatsApp as responderNoWhatsApp} from '../src/services/whatsappConversation.js';
import {interpretOrder as interpretarPedido} from '../../ai/orderInterpreter.mjs';
import {whatsappRouter as roteadorDoWhatsApp} from '../src/routes/whatsapp.js';

const ambiente={appOrigin:'https://ki-sabor.example',whatsapp:{phoneId:'123456',verifyToken:'verify-for-automated-testing',appSecret:'secret-for-automated-testing'}};
const contato={name:'Cliente de teste',phone:'5512999991234',env: ambiente};
const catalogo={products:[{id:1,name:'Calabresa',station:'PIZZAIOLO'}],sizes:[{code:'M',name:'Média',slices_count:6}],crusts:[]};
const item={flavorIds:[1],sizeCode:'M',quantity:1,crustId:null,sliceCounts:null,notes:''};

test('configuração opt-in e bloqueio de demonstração',()=>{
  assert.equal(configuracoesDoWhatsApp({}).enabled,false);
  assert.throws(()=>configuracoesDoWhatsApp({WHATSAPP_ENABLED:'1'}),/incompleta/);
  assert.throws(()=>configuracoesDoWhatsApp({WHATSAPP_ENABLED:'1',KS_PUBLIC_DEMO:'1'}),/demonstração/);
});

test('área de serviço inclui Lorena e Canas e não mistura bairros iguais de municípios diferentes',()=>{
  assert.equal(cidadeAtendida({localidade:'Canas',uf:'SP'}),'Canas');
  assert.equal(cidadeAtendida({localidade:'Lorena',uf:'SP'}),'Lorena');
  assert.throws(()=>cidadeAtendida({localidade:'Cachoeira Paulista',uf:'SP'}),{code:'DELIVERY_CITY'});
  assert.throws(()=>cidadeAtendida({localidade:'Canas',uf:'MG'}),{code:'DELIVERY_CITY'});
  assert.equal(ruaDoCep({logradouro:'Rua Oficial'},'Outra rua'),'Rua Oficial');
  assert.equal(ruaDoCep({logradouro:''},'Rua das Flores'),'Rua das Flores');
  assert.throws(()=>ruaDoCep({},''),{code:'DELIVERY_STREET_REQUIRED'});
  assert.equal(chaveDaRegiaoDeEntrega({city:'Canas'}),'CANAS');
  assert.throws(()=>exigirMesmaRegiaoDeEntrega([{city:'Canas',neighborhood:'Centro'},{city:'Lorena',neighborhood:'Centro'}]));
});

test('webhook aceita somente assinatura válida e eventos do número comercial configurado',async()=>{
  const app=express();
  const seen=[];
  app.use('/hook',roteadorDoWhatsApp(ambiente,async eventos=>seen.push(...eventos)));
  const servidor=app.listen(0,'127.0.0.1');
  await new Promise(resolver=>servidor.once('listening',resolver));
  const url='http://127.0.0.1:'+servidor.address().port+'/hook';
  try{
    const consulta=new URLSearchParams({'hub.mode':'subscribe','hub.verify_token':ambiente.whatsapp.verifyToken,'hub.challenge':'987654'});
    assert.equal(await (await fetch(url+'?'+consulta)).text(),'987654');
    const mensagem={id:'wamid.test-message1',from:contato.phone,timestamp:String(Math.floor(Date.now()/1000)),type:'text',text:{body:'2'}};
    const change=telefone=>({field:'messages',value:{metadata:{phone_number_id:telefone},messages:[mensagem]}});
    const corpo=JSON.stringify({object:'whatsapp_business_account',entry:[{changes:[change('other'),change(ambiente.whatsapp.phoneId)]}]});
    const signature='sha256='+createHmac('sha256',ambiente.whatsapp.appSecret).update(corpo).digest('hex');
    const enviar=valor=>fetch(url,{method:'POST',body: corpo,headers:{'Content-Type':'application/json','X-Hub-Signature-256':valor}});
    assert.equal((await enviar('invalid')).status,403);
    assert.equal(seen.length,0);
    assert.equal((await enviar(signature)).status,200);
    assert.equal(seen.length,1);
    assert.equal(seen[0].text,'2');
  }finally{servidor.close();}
});

test('conversa valida CEP e exige o código da revisão antes de criar pedido',async()=>{
  const writes=[];
  let interpretations=0;
  const deps={
    cepLookup:async cep=>{assert.equal(cep,'12615-000');return {city:'Canas'};},
    catalog:async()=>catalogo,
    interpret:async()=>{interpretations++;return {intent:'order',items:[item]};},
    build:async()=>({items:[{flavors:[catalogo.products[0]],sizeCode:'M',quantity:1,totalCents:4300}]}),
    pickup:async dados=>{writes.push(dados);return {orderId:22,totalCents:4300};},
  };
  const enviar=(texto,estado)=>responderNoWhatsApp({...contato,text: texto,state: estado},deps);
  assert.match((await enviar('uma calabresa')).reply,/Digite 1/);
  const mode=await enviar('2');
  const localizacao=await enviar('12615-000',mode.state);
  assert.equal(interpretations,0);
  const rascunho=await enviar('uma pizza média de calabresa',localizacao.state);
  assert.match(rascunho.reply,/43,00/);
  await enviar('CONFIRMAR 000000',rascunho.state);
  assert.equal(writes.length,0);
  const confirmed=await enviar('CONFIRMAR '+rascunho.state.pending.code,rascunho.state);
  assert.match(confirmed.reply,/#22/);
  assert.deepEqual(confirmed.state,{});
  assert.equal(writes[0].entrySource,'WHATSAPP');
  assert.equal(writes[0].payload.customerPhone,'12999991234');
  assert.equal(writes[0].idempotencyKey,rascunho.state.pending.key);
});

test('interpretação usa resposta estruturada e não solicita armazenamento do provedor',async()=>{
  const respostaAoCliente=await interpretarPedido({aiKey:'test',model:'gpt-4.1-mini'},catalogo,'calabresa',async (url,opcoes)=>{
    assert.equal(url,'https://api.openai.com/v1/responses');
    const corpo=JSON.parse(opcoes.body);
    assert.equal(corpo.store,false);
    assert.equal(corpo.text.format.strict,true);
    assert.equal(JSON.parse(corpo.input).text,'calabresa');
    return {ok:true,json:async()=>({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({intent:'order',items:[item]})}]}]})};
  });
  assert.deepEqual(respostaAoCliente.items,[item]);
});
