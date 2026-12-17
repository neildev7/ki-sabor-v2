import {randomUUID} from 'node:crypto';
import {pool as conexoes,tx as transacao} from '../db/pool.js';
import {issuerConfig as configuracaoDoEmissor,buildInvoice as montarNotaFiscal,callFocus as consultarFocus,fileUrl as urlDoArquivo,problem} from '../core/nfce.js';
import {parseDbJson as interpretarJsonDoBanco} from '../core/dbJson.js';
import {fail as falhar,AppError as ErroDaAplicacao} from '../core/errors.js';

async function snapshot(c,id){
 const [[r]]=await c.execute(`SELECT r.id,r.total_cents,r.service_cents,r.created_at,r.source,s.register_code FROM receipts r JOIN cash_shifts s ON r.cash_shift_id=s.id WHERE r.id=?`,[id]);
 const [itens]=await c.execute(`SELECT oi.id,oi.order_id,t.number,MAX(IF(p.station='PIZZAIOLO',oi.size_code,NULL)) pizza_size,oi.quantity,oi.unit_cents,oi.total_cents,oi.crust_option_id,co.name crust,
  GROUP_CONCAT(p.name ORDER BY f.position SEPARATOR ' / ') flavors,
  GROUP_CONCAT(p.id ORDER BY f.position SEPARATOR '+') codes
  FROM receipt_allocations ra JOIN orders o ON o.id=ra.order_id
  JOIN order_items oi ON o.id=oi.order_id JOIN order_item_flavors f ON oi.id=f.order_item_id
  JOIN products p ON p.id=f.product_id LEFT JOIN tables t ON t.id=o.table_id
  LEFT JOIN crust_options co ON co.id=oi.crust_option_id
  WHERE ra.receipt_id=? GROUP BY oi.id,t.number,co.name ORDER BY oi.id`,[id]);
 const [partes]=await c.execute('SELECT method,amount_cents FROM receipt_parts WHERE receipt_id=?',[id]);
 return {id:Number(r.id),createdAt:r.created_at,register:r.register_code,delivery:r.source==='COURIER',
  total:Number(r.total_cents),service:Number(r.service_cents),
  tables:[...new Set(itens.map(i=>i.number).filter(Boolean))],
  items:itens.map(i=>({orderId:Number(i.order_id),sku:i.codes+(['M','B'].includes(i.pizza_size)?'-'+i.pizza_size:'')+(i.crust_option_id?'-B'+i.crust_option_id:''),
    name:i.flavors+(i.pizza_size?' · '+({G:'Grande',M:'Média',B:'Brotinho'}[i.pizza_size]||i.pizza_size):'')+(i.crust?' · Borda de '+i.crust:''),qty:Number(i.quantity),unit:Number(i.unit_cents),total:Number(i.total_cents)})),
  payments:partes.map(p=>({method:p.method,amount:Number(p.amount_cents)}))};
}

async function registrarVenda(c, id) {
 const venda=await snapshot(c,id);
 const cfg=configuracaoDoEmissor();
 await c.execute('INSERT INTO receipt_documents(receipt_id,reference_code,sale_json,environment,issuer) VALUES(?,?,?,?,?)',
  [id,randomUUID(),JSON.stringify(venda),cfg?.mode||'off',cfg?.profile.cnpj||null]);
}

export { registrarVenda as recordSale };

function sameIssuer(documento,cfg){
 return Boolean(cfg&&documento.environment===cfg.mode&&documento.issuer===cfg.profile.cnpj);
}

async function listarDocumentos(caixa, before) {
 const [receipts]=await conexoes.execute(`SELECT r.id,r.total_cents total,r.created_at createdAt,d.state,d.environment
 FROM receipts r JOIN cash_shifts s ON s.id=r.cash_shift_id LEFT JOIN receipt_documents d ON d.receipt_id=r.id
 WHERE s.register_code=? AND r.id<? ORDER BY r.id DESC LIMIT 31`,[caixa,before||Number.MAX_SAFE_INTEGER]);
 return {receipts:receipts.slice(0,30),more:receipts.length>30};
}

export { listarDocumentos as listDocuments };

async function readDoc(c,id,caixa,bloqueio=false){
 const [[documento]]=await c.execute(`SELECT r.id,d.* FROM receipts r JOIN cash_shifts s ON s.id=r.cash_shift_id
 LEFT JOIN receipt_documents d ON d.receipt_id=r.id WHERE r.id=? AND s.register_code=?`+(bloqueio?' FOR UPDATE':''),[id,caixa]);
 if(!documento)falhar('WRONG_REGISTER',409);
 return documento;
}

async function detalheDoDocumento(id, caixa) {
 const documento=await readDoc(conexoes,id,caixa);
 const venda=documento.sale_json?interpretarJsonDoBanco(documento.sale_json):await snapshot(conexoes,id);
 const resultado=documento.response_json?interpretarJsonDoBanco(documento.response_json):{};
 const authorized=documento.state==='AUTHORIZED';
 return {sale: venda,state:documento.state||'HISTORIC',environment:documento.environment||'off',connected:sameIssuer(documento,configuracaoDoEmissor()),
   ref:documento.reference_code,message:resultado.message||'',key:authorized?resultado.key:null,number:resultado.number,series:resultado.series,
   xml:authorized&&Boolean(resultado.archive),danfe:authorized&&Boolean(resultado.danfe)};
}

export { detalheDoDocumento as documentDetail };

async function processarDocumento(id, caixa, acao, usuarioId, cardType) {
 const cfg=configuracaoDoEmissor();
 if(!cfg)problem('Emissor não configurado. Nenhuma nota foi enviada.');
 if(!['issue','consult'].includes(acao))falhar('INVALID_INPUT',400);
 const documento=await transacao(async c=>{
  const documento=await readDoc(c,id,caixa,true);
  if(!sameIssuer(documento,cfg))problem('Este recebimento não pertence ao emissor e ambiente configurados.');
  if(acao==='issue'){
   if(!['NEW','REJECTED'].includes(documento.state))problem('Já existe uma solicitação. Consulte a nota antes de prosseguir.');
   const venda=interpretarJsonDoBanco(documento.sale_json);
   for(const p of venda.payments)if(p.method==='CARD')p.cardType=cardType;
   documento.request=montarNotaFiscal(venda,cfg);
   await c.execute("UPDATE receipt_documents SET state='PROCESSING',request_json=?,response_json=NULL WHERE receipt_id=?",[JSON.stringify(documento.request),id]);
   await c.execute("UPDATE fiscal_queue f JOIN receipt_allocations a ON a.order_id=f.order_id SET f.attempts=f.attempts+1 WHERE a.receipt_id=?",[id]);
  }else if(documento.state==='NEW')problem('Esta venda ainda não foi enviada.');
  await c.execute("INSERT INTO audit_log(user_id,action,entity_type,entity_id,data_json,created_at) VALUES(?,?,'RECEIPT',?,?,NOW())",
   [usuarioId,acao==='issue'?'NFCE_ISSUE':'NFCE_CHECK',String(id),JSON.stringify({ref:documento.reference_code,mode:cfg.mode})]);
  return documento;
 });
 let resultado;
 try{
  resultado=await consultarFocus(cfg,documento.reference_code,documento.request);
 }catch(e){
  if(e instanceof ErroDaAplicacao)throw e;
  problem('Conexão interrompida. Consulte o emissor pela mesma referência.',502);
 }
 if(resultado.state==='AUTHORIZED'){
  try{
   const xml=await fetch(urlDoArquivo(cfg,resultado.xml,'xml'),{redirect:'error',signal:AbortSignal.timeout(10000)});
   if(!xml.ok)throw Error();
   const bytes=Buffer.from(await xml.arrayBuffer());
   const content=bytes.toString('utf8');
   if(bytes.length>2000000||!content.includes(resultado.key)||!/<(?:\w+:)?nfeProc\b/.test(content)||!/<(?:\w+:)?protNFe\b/.test(content))throw Error();
   resultado.archive=bytes.toString('base64');
  }catch{ resultado.message='Autorização recebida. Consulte novamente para recuperar o XML processado.'; }
 }
 await transacao(async c=>{
  const anterior=await readDoc(c,id,caixa,true);
  if(anterior.state==='CANCELLED'||anterior.state==='DENIED'||(anterior.state==='AUTHORIZED'&&!['AUTHORIZED','CANCELLED'].includes(resultado.state)))return;
  const old=anterior.response_json?interpretarJsonDoBanco(anterior.response_json):{};
  if(old.key&&resultado.key&&old.key!==resultado.key)problem('Chave fiscal divergente. Verifique no emissor.');
  if(old.archive&&!resultado.archive)resultado.archive=old.archive;
  await c.execute('UPDATE receipt_documents SET state=?,response_json=? WHERE receipt_id=?',[resultado.state,JSON.stringify(resultado),id]);
  if(cfg.mode==='producao'){
   const status=resultado.state==='AUTHORIZED'?'AUTHORIZED':['REJECTED','DENIED','CANCELLED'].includes(resultado.state)?'REJECTED':'PENDING';
   await c.execute(`UPDATE fiscal_queue f JOIN receipt_allocations a ON a.order_id=f.order_id
    SET f.status=?,f.access_key=?,f.number=?,f.series=?,f.rejection_code=?,f.rejection_message=? WHERE a.receipt_id=?`,
    [status,resultado.key||null,resultado.number||null,resultado.series||null,resultado.code||null,status==='REJECTED'?resultado.message:null,id]);
  }
 });
 return detalheDoDocumento(id,caixa);
}

export { processarDocumento as processDocument };

async function arquivoDoDocumento(id, caixa, formato) {
 const documento=await readDoc(conexoes,id,caixa);
 if(documento.state!=='AUTHORIZED')problem('Documento sem autorização confirmada.');
 const resultado=interpretarJsonDoBanco(documento.response_json);
 if(formato==='xml'&&resultado.archive)return {name:resultado.key+'.xml',data:Buffer.from(resultado.archive,'base64')};
 if(formato==='danfe'&&resultado.danfe){
  const origem=documento.environment==='producao'?'https://api.focusnfe.com.br':'https://homologacao.focusnfe.com.br';
  return {url:urlDoArquivo({origin: origem},resultado.danfe,'danfe').href};
 }
 problem('Arquivo ainda indisponível. Consulte novamente.');
}

export { arquivoDoDocumento as documentFile };
