import {test} from 'node:test';
import assert from 'node:assert/strict';
import {issuerConfig,buildInvoice,parseResponse,callFocus,fileUrl} from '../src/core/nfce.js';
import {receiptLines,ticketPDF} from '../../frontend/src/pages/Caixa/ticket.js';

// Entradas fictícias de teste. Nenhuma requisição chega a um emissor.
const sale={id:1,createdAt:'2026-12-14T23:45:17Z',tables:[7],service:335,total:3685,
 items:[{sku:'1',name:'Porção da casa',qty:1,unit:3350,total:3350}],payments:[{method:'CARD',cardType:'03',amount:3685}]};
const tax={codigo_ncm:'00000000',cfop:'0000',icms_origem:'0',icms_situacao_tributaria:'000',pis_situacao_tributaria:'00',cofins_situacao_tributaria:'00'};
const config={mode:'homologacao',origin:'https://homologacao.focusnfe.com.br',token:'teste',profile:{cnpj:'00000000000000',natureza_operacao:'TESTE',items:{1:tax,SERVICO:tax},payments:{CARD:{forma_pagamento:'03'}}}};
const example={status:'autorizado',chave_nfe:'352612'+'0'.repeat(14)+'65'+'0'.repeat(22),cnpj_emitente:config.profile.cnpj,ref:'abc',status_sefaz:'100'};
test('configuração pública e configuração incompleta mantêm emissão desativada',()=>{
 assert.equal(issuerConfig({KS_PUBLIC_DEMO:'1',NFCE_MODE:'producao'}),null);
 assert.equal(issuerConfig({NFCE_MODE:'homologacao'}),null);
});
test('serviço separado respeita o total e exige parametrização fiscal',()=>{
 const payload=buildInvoice(sale,config,new Date('2026-12-15T01:40:00Z'));
 assert.equal(payload.data_emissao,'2026-12-14T22:40:00-03:00');
 assert.equal(payload.items.length,2);
 assert.equal(payload.items[1].valor_bruto,'3.35');
 assert.equal(payload.valor_total,'36.85');
 assert.equal(payload.formas_pagamento[0].valor_pagamento,'36.85');
 assert.throws(()=>buildInvoice({...sale,total:3700},config),/divergentes/);
 assert.throws(()=>buildInvoice({...sale,delivery:true},config),/Entrega/);
 assert.throws(()=>buildInvoice(sale,{...config,profile:{...config.profile,items:{1:tax}}}),/Serviço/);
});
test('consulta usa a mesma referência. Contingência não é autorização',async()=>{
 const urls=[];
 const fake=async (url,opts)=>{
   urls.push(url);
   return Response.json({...example,contingencia_offline:opts.method==='POST'});
 };
 assert.equal((await callFocus(config,'abc',buildInvoice(sale,config),fake)).state,'CONTINGENCY');
 assert.equal((await callFocus(config,'abc',null,fake)).state,'AUTHORIZED');
 assert.deepEqual(urls,[config.origin+'/v2/nfce?ref=abc',config.origin+'/v2/nfce/abc']);
 assert.equal(parseResponse({...example,status:'erro_autorizacao'},config,'abc').state,'REJECTED');
 assert.equal(parseResponse({...example,status:'denegado'},config,'abc').state,'DENIED');
 assert.equal(parseResponse({...example,status:'contingencia_offline'},config,'abc').state,'CONTINGENCY');
 assert.throws(()=>parseResponse({...example,ref:'outra'},config,'abc'));
 assert.throws(()=>parseResponse({...example,chave_nfe:''},config,'abc'));
 assert.throws(()=>fileUrl(config,'//outro.invalid/x.xml','xml'));
});
test('vias de 58 e 80 mm com PDF sem valor fiscal e valores em centavos',async()=>{
 for(const width of [58,80])for(const copy of ['Via do consumidor','Via do estabelecimento']){
  const lines=receiptLines(sale,'Salão de baixo',width,copy);
  assert.ok(lines.some(l=>l.trim()===copy));
  assert.ok(lines.every(l=>l.length<=(width===58?32:44)));
  assert.match(lines.join(' '),/NÃO FISCAL/);
  assert.match(lines.join(' '),/R\$ 36,85/);
  const pdf=await ticketPDF(lines,width).text();
  assert.match(pdf,/^%PDF-1.4/);
  const paper=Number(pdf.match(/MediaBox \[0 0 (\S+)/)[1]);
  assert.ok(Math.abs(paper*25.4/72-width)<0.01);
  const offset=Number(pdf.match(/startxref\n(\d+)/)[1]);
  assert.equal(pdf.slice(offset,offset+4),'xref');
 }
});
