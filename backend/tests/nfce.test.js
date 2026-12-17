import {test} from 'node:test';
import assert from 'node:assert/strict';
import {issuerConfig as configuracaoDoEmissor,buildInvoice as montarNotaFiscal,parseResponse,callFocus as consultarFocus,fileUrl as urlDoArquivo} from '../src/core/nfce.js';
import {receiptLines as linhasDoComprovante,ticketPDF as gerarPdfDoComprovante} from '../../frontend/src/pages/Caixa/ticket.js';

// Entradas fictícias de teste. Nenhuma requisição chega a um emissor.
const venda={id:1,createdAt:'2026-12-14T23:45:17Z',tables:[7],service:335,total:3685,
 items:[{sku:'1',name:'Porção da casa',qty:1,unit:3350,total:3350}],payments:[{method:'CARD',cardType:'03',amount:3685}]};
const tax={codigo_ncm:'00000000',cfop:'0000',icms_origem:'0',icms_situacao_tributaria:'000',pis_situacao_tributaria:'00',cofins_situacao_tributaria:'00'};
const configuracao={mode:'homologacao',origin:'https://homologacao.focusnfe.com.br',token:'teste',profile:{cnpj:'00000000000000',natureza_operacao:'TESTE',items:{1:tax,SERVICO:tax},payments:{CARD:{forma_pagamento:'03'}}}};
const example={status:'autorizado',chave_nfe:'352612'+'0'.repeat(14)+'65'+'0'.repeat(22),cnpj_emitente:configuracao.profile.cnpj,ref:'abc',status_sefaz:'100'};
test('configuração pública e configuração incompleta mantêm emissão desativada',()=>{
 assert.equal(configuracaoDoEmissor({KS_PUBLIC_DEMO:'1',NFCE_MODE:'producao'}),null);
 assert.equal(configuracaoDoEmissor({NFCE_MODE:'homologacao'}),null);
});
test('serviço separado respeita o total e exige parametrização fiscal',()=>{
 const dadosPedido=montarNotaFiscal(venda,configuracao,new Date('2026-12-15T01:40:00Z'));
 assert.equal(dadosPedido.data_emissao,'2026-12-14T22:40:00-03:00');
 assert.equal(dadosPedido.items.length,2);
 assert.equal(dadosPedido.items[1].valor_bruto,'3.35');
 assert.equal(dadosPedido.valor_total,'36.85');
 assert.equal(dadosPedido.formas_pagamento[0].valor_pagamento,'36.85');
 assert.throws(()=>montarNotaFiscal({...venda,total:3700},configuracao),/divergentes/);
 assert.throws(()=>montarNotaFiscal({...venda,delivery:true},configuracao),/Entrega/);
 assert.throws(()=>montarNotaFiscal(venda,{...configuracao,profile:{...configuracao.profile,items:{1:tax}}}),/Serviço/);
});
test('consulta usa a mesma referência. Contingência não é autorização',async()=>{
 const urls=[];
 const fake=async (url,opts)=>{
   urls.push(url);
   return Response.json({...example,contingencia_offline:opts.method==='POST'});
 };
 assert.equal((await consultarFocus(configuracao,'abc',montarNotaFiscal(venda,configuracao),fake)).state,'CONTINGENCY');
 assert.equal((await consultarFocus(configuracao,'abc',null,fake)).state,'AUTHORIZED');
 assert.deepEqual(urls,[configuracao.origin+'/v2/nfce?ref=abc',configuracao.origin+'/v2/nfce/abc']);
 assert.equal(parseResponse({...example,status:'erro_autorizacao'},configuracao,'abc').state,'REJECTED');
 assert.equal(parseResponse({...example,status:'denegado'},configuracao,'abc').state,'DENIED');
 assert.equal(parseResponse({...example,status:'contingencia_offline'},configuracao,'abc').state,'CONTINGENCY');
 assert.throws(()=>parseResponse({...example,ref:'outra'},configuracao,'abc'));
 assert.throws(()=>parseResponse({...example,chave_nfe:''},configuracao,'abc'));
 assert.throws(()=>urlDoArquivo(configuracao,'//outro.invalid/x.xml','xml'));
});
test('vias de 58 e 80 mm com PDF sem valor fiscal e valores em centavos',async()=>{
 for(const largura of [58,80])for(const copiar of ['Via do consumidor','Via do estabelecimento']){
  const lines=linhasDoComprovante(venda,'Salão de baixo',largura,copiar);
  assert.ok(lines.some(l=>l.trim()===copiar));
  assert.ok(lines.every(l=>l.length<=(largura===58?32:44)));
  assert.match(lines.join(' '),/NÃO FISCAL/);
  assert.match(lines.join(' '),/R\$ 36,85/);
  const pdf=await gerarPdfDoComprovante(lines,largura).text();
  assert.match(pdf,/^%PDF-1.4/);
  const paper=Number(pdf.match(/MediaBox \[0 0 (\S+)/)[1]);
  assert.ok(Math.abs(paper*25.4/72-largura)<0.01);
  const offset=Number(pdf.match(/startxref\n(\d+)/)[1]);
  assert.equal(pdf.slice(offset,offset+4),'xref');
 }
});
