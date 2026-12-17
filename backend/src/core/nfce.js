import {readFileSync} from 'node:fs';
import {AppError as ErroDaAplicacao} from './errors.js';

const origins={homologacao:'https://homologacao.focusnfe.com.br',producao:'https://api.focusnfe.com.br'};
export function problem(mensagem,status=409){
  throw new ErroDaAplicacao('FISCAL',status,mensagem);
}

function configuracaoDoEmissor(ambiente=process.env) {
  const mode=ambiente.NFCE_MODE;
  if(!Object.hasOwn(origins,mode)||ambiente.KS_PUBLIC_DEMO==='1'||!ambiente.NFCE_FOCUS_TOKEN||!ambiente.NFCE_PROFILE_PATH)return null;
  if(mode==='producao'&&(ambiente.NODE_ENV!=='production'||ambiente.DEMO_OPERATION_READY==='1'||ambiente.ALLOW_LOCAL_TABLE_PICKER==='1'||!ambiente.NFCE_GO_LIVE_CNPJ))return null;
  try{
    const profile=JSON.parse(readFileSync(ambiente.NFCE_PROFILE_PATH,'utf8'));
    if(!/^\d{14}$/.test(profile.cnpj)||!profile.items||!profile.payments||!profile.natureza_operacao)return null;
    if(mode==='producao'&&ambiente.NFCE_GO_LIVE_CNPJ!==profile.cnpj)return null;
    return {mode,origin:origins[mode],token:ambiente.NFCE_FOCUS_TOKEN,profile};
  }catch{return null}
}

export { configuracaoDoEmissor as issuerConfig };
const valor=n=>(n/100).toFixed(2);

function montarNotaFiscal(venda, configuracao, agora=new Date()) {
  const {profile,mode}=configuracao;
  if(venda.delivery)problem('Entrega exige cadastro fiscal do destinatário. Use o emissor da pizzaria.');
  const lines=[...venda.items];
  if(venda.service)lines.push({name:'Serviço',sku:'SERVICO',qty:1,unit:venda.service,total:venda.service});
  if(!lines.length||lines.some(l=>l.qty*l.unit!==l.total)||lines.reduce((n,l)=>n+l.total,0)!==venda.total||venda.payments.reduce((n,p)=>n+p.amount,0)!==venda.total)problem('Valores divergentes. Confira o recebimento.');
  const itens=lines.map((linha,i)=>{
    const tax=profile.items[linha.sku];
    if(!tax||!/^\d{8}$/.test(tax.codigo_ncm)||!/^\d{4}$/.test(tax.cfop)||tax.icms_origem==null||!tax.icms_situacao_tributaria||!tax.pis_situacao_tributaria||!tax.cofins_situacao_tributaria)problem('Cadastro fiscal incompleto para '+linha.name+' (código '+linha.sku+').');
    return {...tax,numero_item:i+1,codigo_produto:linha.sku,
      descricao:mode==='homologacao'&&!i?'NOTA FISCAL EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL':linha.name.slice(0,120),
      unidade_comercial:'UN',unidade_tributavel:'UN',quantidade_comercial:linha.qty,quantidade_tributavel:linha.qty,
      valor_unitario_comercial:valor(linha.unit),valor_unitario_tributavel:valor(linha.unit),valor_bruto:valor(linha.total)};
  });
  const formas_pagamento=venda.payments.map(p=>{
    const metodo=profile.payments[p.method];
    if(!metodo?.forma_pagamento)problem('Forma de pagamento sem configuração fiscal.');
    if(p.method==='CARD'&&!['03','04'].includes(p.cardType))problem('Informe crédito ou débito antes de emitir.');
    return {...metodo,forma_pagamento:p.method==='CARD'?p.cardType:metodo.forma_pagamento,valor_pagamento:valor(p.amount)};
  });
  return {cnpj_emitente:profile.cnpj,natureza_operacao:profile.natureza_operacao,data_emissao:new Date(agora.getTime()-3*3600000).toISOString().slice(0,19)+'-03:00',
    tipo_documento:'1',finalidade_emissao:'1',local_destino:'1',modalidade_frete:'9',presenca_comprador:'1',
    indicador_inscricao_estadual_destinatario:'9',valor_produtos:valor(venda.total),valor_total:valor(venda.total),items: itens,formas_pagamento};
}

export { montarNotaFiscal as buildInvoice };

export function parseResponse(dados,configuracao,ref){
  if(!dados||dados.ref!==ref||String(dados.cnpj_emitente)!==configuracao.profile.cnpj)problem('Retorno divergente. Consulte a referência antes de prosseguir.',502);
  const estado=dados.status;
  const mensagem=String(dados.mensagem_sefaz||dados.mensagem||'').slice(0,230);
  if(estado==='cancelado')return {state:'CANCELLED',message: mensagem};
  if(estado==='denegado')return {state:'DENIED',message:mensagem||'Uso denegado. Confira a nota no emissor.'};
  if(estado==='erro_autorizacao')return {state:'REJECTED',message: mensagem,code:String(dados.status_sefaz||'')};
  if(estado==='contingencia_offline'||(dados.contingencia_offline&&!dados.contingencia_offline_efetivada))return {state:'CONTINGENCY',message:'Aguardando autorização da SEFAZ.'};
  if(estado!=='autorizado')return {state:'PROCESSING',message: mensagem};
  const chave=String(dados.chave_nfe||'').replace(/^NFe/,'');
  if(!/^\d{44}$/.test(chave)||chave.slice(6,20)!==configuracao.profile.cnpj||chave.slice(20,22)!=='65'||!['100','150'].includes(String(dados.status_sefaz)))problem('Autorização fiscal não confirmada. Consulte novamente.',502);
  return {state:'AUTHORIZED',key: chave,number:String(dados.numero||''),series:String(dados.serie??''),message: mensagem,
    xml:dados.caminho_xml_nota_fiscal,danfe:dados.caminho_danfe};
}

function urlDoArquivo(configuracao, caminho, formato) {
  if(typeof caminho!=='string'||!caminho.startsWith('/')||caminho.startsWith('//')||caminho.includes('\\'))problem('Arquivo indisponível.',502);
  const url=new URL(caminho,configuracao.origin);
  if(url.origin!==configuracao.origin||!url.pathname.toLowerCase().endsWith(formato==='xml'?'.xml':'.html')||url.pathname.startsWith('/v2/'))problem('Caminho de arquivo inválido.',502);
  return url;
}

export { urlDoArquivo as fileUrl };

async function consultarFocus(configuracao, ref, dadosPedido, enviar=fetch) {
  const caminho=dadosPedido?'/v2/nfce?ref='+encodeURIComponent(ref):'/v2/nfce/'+encodeURIComponent(ref);
  const authorization='Basic '+Buffer.from(configuracao.token+':').toString('base64');
  const resposta=await enviar(configuracao.origin+caminho,{method:dadosPedido?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(18000),
    headers:{authorization,'Content-Type':'application/json',accept:'application/json'},body:dadosPedido?JSON.stringify(dadosPedido):undefined});
  if(!resposta.ok){
    if(resposta.status===400&&dadosPedido)return {state:'REJECTED',message:'O emissor recusou os dados. Confira o cadastro fiscal antes de tentar novamente.'};
    problem('Resposta inconclusiva do emissor. Consulte a referência antes de reenviar.',502);
  }
  return parseResponse(await resposta.json(),configuracao,ref);
}

export { consultarFocus as callFocus };
