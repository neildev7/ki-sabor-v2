import {readFileSync} from 'node:fs';
import {AppError} from './errors.js';

const origins={homologacao:'https://homologacao.focusnfe.com.br',producao:'https://api.focusnfe.com.br'};
export function problem(message,status=409){
  throw new AppError('FISCAL',status,message);
}
export function issuerConfig(env=process.env){
  const mode=env.NFCE_MODE;
  if(!Object.hasOwn(origins,mode)||env.KS_PUBLIC_DEMO==='1'||!env.NFCE_FOCUS_TOKEN||!env.NFCE_PROFILE_PATH)return null;
  if(mode==='producao'&&(env.NODE_ENV!=='production'||env.DEMO_OPERATION_READY==='1'||env.ALLOW_LOCAL_TABLE_PICKER==='1'||!env.NFCE_GO_LIVE_CNPJ))return null;
  try{
    const profile=JSON.parse(readFileSync(env.NFCE_PROFILE_PATH,'utf8'));
    if(!/^\d{14}$/.test(profile.cnpj)||!profile.items||!profile.payments||!profile.natureza_operacao)return null;
    if(mode==='producao'&&env.NFCE_GO_LIVE_CNPJ!==profile.cnpj)return null;
    return {mode,origin:origins[mode],token:env.NFCE_FOCUS_TOKEN,profile};
  }catch{return null}
}
const amount=n=>(n/100).toFixed(2);
export function buildInvoice(sale,config,now=new Date()){
  const {profile,mode}=config;
  if(sale.delivery)problem('Entrega exige cadastro fiscal do destinatário. Use o emissor da pizzaria.');
  const lines=[...sale.items];
  if(sale.service)lines.push({name:'Serviço',sku:'SERVICO',qty:1,unit:sale.service,total:sale.service});
  if(!lines.length||lines.some(l=>l.qty*l.unit!==l.total)||lines.reduce((n,l)=>n+l.total,0)!==sale.total||sale.payments.reduce((n,p)=>n+p.amount,0)!==sale.total)problem('Valores divergentes. Confira o recebimento.');
  const items=lines.map((line,i)=>{
    const tax=profile.items[line.sku];
    if(!tax||!/^\d{8}$/.test(tax.codigo_ncm)||!/^\d{4}$/.test(tax.cfop)||tax.icms_origem==null||!tax.icms_situacao_tributaria||!tax.pis_situacao_tributaria||!tax.cofins_situacao_tributaria)problem('Cadastro fiscal incompleto para '+line.name+' (código '+line.sku+').');
    return {...tax,numero_item:i+1,codigo_produto:line.sku,
      descricao:mode==='homologacao'&&!i?'NOTA FISCAL EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL':line.name.slice(0,120),
      unidade_comercial:'UN',unidade_tributavel:'UN',quantidade_comercial:line.qty,quantidade_tributavel:line.qty,
      valor_unitario_comercial:amount(line.unit),valor_unitario_tributavel:amount(line.unit),valor_bruto:amount(line.total)};
  });
  const formas_pagamento=sale.payments.map(p=>{
    const method=profile.payments[p.method];
    if(!method?.forma_pagamento)problem('Forma de pagamento sem configuração fiscal.');
    if(p.method==='CARD'&&!['03','04'].includes(p.cardType))problem('Informe crédito ou débito antes de emitir.');
    return {...method,forma_pagamento:p.method==='CARD'?p.cardType:method.forma_pagamento,valor_pagamento:amount(p.amount)};
  });
  return {cnpj_emitente:profile.cnpj,natureza_operacao:profile.natureza_operacao,data_emissao:new Date(now.getTime()-3*3600000).toISOString().slice(0,19)+'-03:00',
    tipo_documento:'1',finalidade_emissao:'1',local_destino:'1',modalidade_frete:'9',presenca_comprador:'1',
    indicador_inscricao_estadual_destinatario:'9',valor_produtos:amount(sale.total),valor_total:amount(sale.total),items,formas_pagamento};
}

export function parseResponse(data,config,ref){
  if(!data||data.ref!==ref||String(data.cnpj_emitente)!==config.profile.cnpj)problem('Retorno divergente. Consulte a referência antes de prosseguir.',502);
  const state=data.status;
  const message=String(data.mensagem_sefaz||data.mensagem||'').slice(0,230);
  if(state==='cancelado')return {state:'CANCELLED',message};
  if(state==='denegado')return {state:'DENIED',message:message||'Uso denegado. Confira a nota no emissor.'};
  if(state==='erro_autorizacao')return {state:'REJECTED',message,code:String(data.status_sefaz||'')};
  if(state==='contingencia_offline'||(data.contingencia_offline&&!data.contingencia_offline_efetivada))return {state:'CONTINGENCY',message:'Aguardando autorização da SEFAZ.'};
  if(state!=='autorizado')return {state:'PROCESSING',message};
  const key=String(data.chave_nfe||'').replace(/^NFe/,'');
  if(!/^\d{44}$/.test(key)||key.slice(6,20)!==config.profile.cnpj||key.slice(20,22)!=='65'||!['100','150'].includes(String(data.status_sefaz)))problem('Autorização fiscal não confirmada. Consulte novamente.',502);
  return {state:'AUTHORIZED',key,number:String(data.numero||''),series:String(data.serie??''),message,
    xml:data.caminho_xml_nota_fiscal,danfe:data.caminho_danfe};
}

export function fileUrl(config,path,format){
  if(typeof path!=='string'||!path.startsWith('/')||path.startsWith('//')||path.includes('\\'))problem('Arquivo indisponível.',502);
  const url=new URL(path,config.origin);
  if(url.origin!==config.origin||!url.pathname.toLowerCase().endsWith(format==='xml'?'.xml':'.html')||url.pathname.startsWith('/v2/'))problem('Caminho de arquivo inválido.',502);
  return url;
}

export async function callFocus(config,ref,payload,send=fetch){
  const path=payload?'/v2/nfce?ref='+encodeURIComponent(ref):'/v2/nfce/'+encodeURIComponent(ref);
  const authorization='Basic '+Buffer.from(config.token+':').toString('base64');
  const res=await send(config.origin+path,{method:payload?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(18000),
    headers:{authorization,'Content-Type':'application/json',accept:'application/json'},body:payload?JSON.stringify(payload):undefined});
  if(!res.ok){
    if(res.status===400&&payload)return {state:'REJECTED',message:'O emissor recusou os dados. Confira o cadastro fiscal antes de tentar novamente.'};
    problem('Resposta inconclusiva do emissor. Consulte a referência antes de reenviar.',502);
  }
  return parseResponse(await res.json(),config,ref);
}
