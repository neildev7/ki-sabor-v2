import {randomUUID} from 'node:crypto';
import {pool,tx} from '../db/pool.js';
import {issuerConfig,buildInvoice,callFocus,fileUrl,problem} from '../core/nfce.js';
import {parseDbJson} from '../core/dbJson.js';
import {fail,AppError} from '../core/errors.js';

async function snapshot(c,id){
 const [[r]]=await c.execute(`SELECT r.id,r.total_cents,r.service_cents,r.created_at,r.source,s.register_code FROM receipts r JOIN cash_shifts s ON r.cash_shift_id=s.id WHERE r.id=?`,[id]);
 const [items]=await c.execute(`SELECT oi.id,oi.order_id,t.number,MAX(IF(p.station='PIZZAIOLO',oi.size_code,NULL)) pizza_size,oi.quantity,oi.unit_cents,oi.total_cents,oi.crust_option_id,co.name crust,
  GROUP_CONCAT(p.name ORDER BY f.position SEPARATOR ' / ') flavors,
  GROUP_CONCAT(p.id ORDER BY f.position SEPARATOR '+') codes
  FROM receipt_allocations ra JOIN orders o ON o.id=ra.order_id
  JOIN order_items oi ON o.id=oi.order_id JOIN order_item_flavors f ON oi.id=f.order_item_id
  JOIN products p ON p.id=f.product_id LEFT JOIN tables t ON t.id=o.table_id
  LEFT JOIN crust_options co ON co.id=oi.crust_option_id
  WHERE ra.receipt_id=? GROUP BY oi.id,t.number,co.name ORDER BY oi.id`,[id]);
 const [parts]=await c.execute('SELECT method,amount_cents FROM receipt_parts WHERE receipt_id=?',[id]);
 return {id:Number(r.id),createdAt:r.created_at,register:r.register_code,delivery:r.source==='COURIER',
  total:Number(r.total_cents),service:Number(r.service_cents),
  tables:[...new Set(items.map(i=>i.number).filter(Boolean))],
  items:items.map(i=>({orderId:Number(i.order_id),sku:i.codes+(['M','B'].includes(i.pizza_size)?'-'+i.pizza_size:'')+(i.crust_option_id?'-B'+i.crust_option_id:''),
    name:i.flavors+(i.pizza_size?' · '+({G:'Grande',M:'Média',B:'Brotinho'}[i.pizza_size]||i.pizza_size):'')+(i.crust?' · Borda de '+i.crust:''),qty:Number(i.quantity),unit:Number(i.unit_cents),total:Number(i.total_cents)})),
  payments:parts.map(p=>({method:p.method,amount:Number(p.amount_cents)}))};
}

export async function recordSale(c,id){
 const sale=await snapshot(c,id);
 const cfg=issuerConfig();
 await c.execute('INSERT INTO receipt_documents(receipt_id,reference_code,sale_json,environment,issuer) VALUES(?,?,?,?,?)',
  [id,randomUUID(),JSON.stringify(sale),cfg?.mode||'off',cfg?.profile.cnpj||null]);
}

function sameIssuer(doc,cfg){
 return Boolean(cfg&&doc.environment===cfg.mode&&doc.issuer===cfg.profile.cnpj);
}

export async function listDocuments(register,before){
 const [receipts]=await pool.execute(`SELECT r.id,r.total_cents total,r.created_at createdAt,d.state,d.environment
 FROM receipts r JOIN cash_shifts s ON s.id=r.cash_shift_id LEFT JOIN receipt_documents d ON d.receipt_id=r.id
 WHERE s.register_code=? AND r.id<? ORDER BY r.id DESC LIMIT 31`,[register,before||Number.MAX_SAFE_INTEGER]);
 return {receipts:receipts.slice(0,30),more:receipts.length>30};
}

async function readDoc(c,id,register,lock=false){
 const [[doc]]=await c.execute(`SELECT r.id,d.* FROM receipts r JOIN cash_shifts s ON s.id=r.cash_shift_id
 LEFT JOIN receipt_documents d ON d.receipt_id=r.id WHERE r.id=? AND s.register_code=?`+(lock?' FOR UPDATE':''),[id,register]);
 if(!doc)fail('WRONG_REGISTER',409);
 return doc;
}

export async function documentDetail(id,register){
 const doc=await readDoc(pool,id,register);
 const sale=doc.sale_json?parseDbJson(doc.sale_json):await snapshot(pool,id);
 const result=doc.response_json?parseDbJson(doc.response_json):{};
 const authorized=doc.state==='AUTHORIZED';
 return {sale,state:doc.state||'HISTORIC',environment:doc.environment||'off',connected:sameIssuer(doc,issuerConfig()),
   ref:doc.reference_code,message:result.message||'',key:authorized?result.key:null,number:result.number,series:result.series,
   xml:authorized&&Boolean(result.archive),danfe:authorized&&Boolean(result.danfe)};
}

export async function processDocument(id,register,action,userId,cardType){
 const cfg=issuerConfig();
 if(!cfg)problem('Emissor não configurado. Nenhuma nota foi enviada.');
 if(!['issue','consult'].includes(action))fail('INVALID_INPUT',400);
 const doc=await tx(async c=>{
  const doc=await readDoc(c,id,register,true);
  if(!sameIssuer(doc,cfg))problem('Este recebimento não pertence ao emissor e ambiente configurados.');
  if(action==='issue'){
   if(!['NEW','REJECTED'].includes(doc.state))problem('Já existe uma solicitação. Consulte a nota antes de prosseguir.');
   const sale=parseDbJson(doc.sale_json);
   for(const p of sale.payments)if(p.method==='CARD')p.cardType=cardType;
   doc.request=buildInvoice(sale,cfg);
   await c.execute("UPDATE receipt_documents SET state='PROCESSING',request_json=?,response_json=NULL WHERE receipt_id=?",[JSON.stringify(doc.request),id]);
   await c.execute("UPDATE fiscal_queue f JOIN receipt_allocations a ON a.order_id=f.order_id SET f.attempts=f.attempts+1 WHERE a.receipt_id=?",[id]);
  }else if(doc.state==='NEW')problem('Esta venda ainda não foi enviada.');
  await c.execute("INSERT INTO audit_log(user_id,action,entity_type,entity_id,data_json,created_at) VALUES(?,?,'RECEIPT',?,?,NOW())",
   [userId,action==='issue'?'NFCE_ISSUE':'NFCE_CHECK',String(id),JSON.stringify({ref:doc.reference_code,mode:cfg.mode})]);
  return doc;
 });
 let result;
 try{
  result=await callFocus(cfg,doc.reference_code,doc.request);
 }catch(e){
  if(e instanceof AppError)throw e;
  problem('Conexão interrompida. Consulte o emissor pela mesma referência.',502);
 }
 if(result.state==='AUTHORIZED'){
  try{
   const xml=await fetch(fileUrl(cfg,result.xml,'xml'),{redirect:'error',signal:AbortSignal.timeout(10000)});
   if(!xml.ok)throw Error();
   const bytes=Buffer.from(await xml.arrayBuffer());
   const content=bytes.toString('utf8');
   if(bytes.length>2000000||!content.includes(result.key)||!/<(?:\w+:)?nfeProc\b/.test(content)||!/<(?:\w+:)?protNFe\b/.test(content))throw Error();
   result.archive=bytes.toString('base64');
  }catch{ result.message='Autorização recebida. Consulte novamente para recuperar o XML processado.'; }
 }
 await tx(async c=>{
  const previous=await readDoc(c,id,register,true);
  if(previous.state==='CANCELLED'||previous.state==='DENIED'||(previous.state==='AUTHORIZED'&&!['AUTHORIZED','CANCELLED'].includes(result.state)))return;
  const old=previous.response_json?parseDbJson(previous.response_json):{};
  if(old.key&&result.key&&old.key!==result.key)problem('Chave fiscal divergente. Verifique no emissor.');
  if(old.archive&&!result.archive)result.archive=old.archive;
  await c.execute('UPDATE receipt_documents SET state=?,response_json=? WHERE receipt_id=?',[result.state,JSON.stringify(result),id]);
  if(cfg.mode==='producao'){
   const status=result.state==='AUTHORIZED'?'AUTHORIZED':['REJECTED','DENIED','CANCELLED'].includes(result.state)?'REJECTED':'PENDING';
   await c.execute(`UPDATE fiscal_queue f JOIN receipt_allocations a ON a.order_id=f.order_id
    SET f.status=?,f.access_key=?,f.number=?,f.series=?,f.rejection_code=?,f.rejection_message=? WHERE a.receipt_id=?`,
    [status,result.key||null,result.number||null,result.series||null,result.code||null,status==='REJECTED'?result.message:null,id]);
  }
 });
 return documentDetail(id,register);
}
export async function documentFile(id,register,format){
 const doc=await readDoc(pool,id,register);
 if(doc.state!=='AUTHORIZED')problem('Documento sem autorização confirmada.');
 const result=parseDbJson(doc.response_json);
 if(format==='xml'&&result.archive)return {name:result.key+'.xml',data:Buffer.from(result.archive,'base64')};
 if(format==='danfe'&&result.danfe){
  const origin=doc.environment==='producao'?'https://api.focusnfe.com.br':'https://homologacao.focusnfe.com.br';
  return {url:fileUrl({origin},result.danfe,'danfe').href};
 }
 problem('Arquivo ainda indisponível. Consulte novamente.');
}
