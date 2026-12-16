import {useState,useEffect,useRef} from 'react';
import {createPortal} from 'react-dom';
import api from '../../services/api';
import {desks} from '../../lib/desk';
import {receiptLines,ticketPDF,money} from './ticket';
import './ReceiptDesk.css';

const label={HISTORIC:'Recebimento anterior',NEW:'NFC-e não enviada',PROCESSING:'Aguardando retorno',CONTINGENCY:'Em contingência, pendente de autorização',AUTHORIZED:'NFC-e autorizada',REJECTED:'NFC-e rejeitada',DENIED:'Uso da NFC-e denegado',CANCELLED:'NFC-e cancelada'};
const status=d=>d.environment==='homologacao'?'Teste • '+label[d.state]:label[d.state]||label.HISTORIC;
const base='/staff/pdv/receipts';
function download(data,name){
 const link=document.createElement('a');
 link.href=URL.createObjectURL(data);link.download=name;
 document.body.appendChild(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}
export default function ReceiptDesk({desk,initialId}){
 const [loading,setLoading]=useState(true);
 const [list,setList]=useState([]),[more,setMore]=useState(false);
 const [selected,pick]=useState(initialId||null),[doc,setDoc]=useState(null);
 const [error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [width,setWidth]=useState(80),[copy,setCopy]=useState('Via do consumidor');
 const [card,setCard]=useState(''),[review,setReview]=useState(false);
 const [reload,bump]=useState(0);
 const page=useRef(null);
 const headers={'X-KS-Register':desk};
 useEffect(()=>{
  let live=true;
  setLoading(true);
  const options={headers:{'X-KS-Register':desk}};
  api.get(base,options).then(({data})=>{
   if(!live)return;
   setList(data.receipts);setMore(data.more);
   pick(prev=>prev||data.receipts[0]?.id||null);
  }).catch(e=>{if(live)setError(e.message)}).finally(()=>{if(live)setLoading(false)});
  return ()=>{live=false};
 },[desk,reload]);
 useEffect(()=>{
  let live=true;
  setDoc(null);setReview(false);setCard('');setError('');
  if(selected)api.get(base+'/'+selected,{headers:{'X-KS-Register':desk}})
    .then(({data})=>{if(live)setDoc(data)})
    .catch(e=>{if(live)setError(e.message)});
  return ()=>{live=false};
 },[selected,desk,reload]);
 async function run(fn){
  if(busy)return;
  setBusy(true);setError('');
  try{await fn()}catch(e){setError(e.message||'Falha ao consultar o documento.')}
  finally{setBusy(false)}
 }
 function process(action){
  run(async()=>{
   try{
    const {data}=await api.post(base+'/'+selected+'/fiscal',{action,cardType:card},{headers});
    setDoc(data);setList(old=>old.map(d=>d.id===selected?{...d,state:data.state}:d));
   }catch(e){
    const {data}=await api.get(base+'/'+selected,{headers});setDoc(data);setList(old=>old.map(d=>d.id===selected?{...d,state:data.state}:d));throw e;
   }finally{setReview(false)}
  });
 }
 function older(){
  run(async()=>{
   const {data}=await api.get(base+'?before='+list.at(-1).id,{headers});
   setList(old=>[...old,...data.receipts]);setMore(data.more);
  });
 }
 async function openFile(format){
  await run(async()=>{
   const {data}=await api.get(base+'/'+selected+'/file?format='+format,{headers});
   if(format==='xml')download(new Blob([data],{type:'application/xml'}),doc.key+'.xml');
   else setDoc(prev=>({...prev,danfeUrl:data.url}));
  });
 }
 const sale=doc?.sale;
 const lines=sale?receiptLines(sale,desks[desk],width,copy):[];
 const canIssue=doc?.connected&&!sale.delivery&&['NEW','REJECTED'].includes(doc.state);
 const hasCard=sale?.payments.some(p=>p.method==='CARD');
 return <section className="receipt-desk" aria-label="Documentos do caixa">
  <div className="receipt-list">
   <header><h2>Recebimentos</h2><button disabled={busy} onClick={()=>{pick(null);bump(v=>v+1)}}>Atualizar</button></header>
   {loading&&<p role="status">Consultando recebimentos…</p>}
   {!loading&&!list.length&&!error&&<p>Os comprovantes aparecem aqui após o pagamento.</p>}
   <div className="receipt-scroll">
    {list.map(r=><button disabled={busy} type="button" key={r.id} aria-pressed={selected===r.id}
     onClick={()=>{pick(r.id);if(window.innerWidth<760)page.current?.scrollIntoView({block:'start'})}}>
     <b>#{r.id} · {new Date(r.createdAt).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})}</b>
     <strong>{money(r.total)}</strong><small>{status(r)}</small>
    </button>)}
    {more&&<button disabled={busy} onClick={older}>Ver anteriores</button>}
   </div>
  </div>
  <div className="receipt-detail" ref={page}>
   {error&&<p className="house-error" role="alert">{error}</p>}
   {sale&&<>
    <h2>Comprovante #{sale.id}</h2>
    <div className="receipt-controls">
     <label>Bobina<select value={width} onChange={e=>setWidth(Number(e.target.value))}><option value={80}>80 mm</option><option value={58}>58 mm</option></select></label>
     <label>Via<select value={copy} onChange={e=>setCopy(e.target.value)}>
       <option>Via do consumidor</option><option>Via do estabelecimento</option>
     </select></label>
    </div>
    <pre className="ticket-preview">{lines.join('\n')}</pre>
    <div className="receipt-controls">
     <button className="primary" onClick={()=>window.print()}>Imprimir comprovante</button>
     <button onClick={()=>download(ticketPDF(lines,width),'comprovante-'+sale.id+'-'+width+'mm.pdf')}>Baixar PDF</button>
    </div>
    <section className="receipt-fiscal">
     <h3>Nota fiscal do consumidor</h3>
     <strong role="status">{status(doc)}</strong>
     {doc.environment==='homologacao'&&<p>Ambiente de teste. Sem validade fiscal.</p>}
     {doc.environment==='off'&&doc.state!=='HISTORIC'&&<p>Emissor não configurado para esta venda. O comprovante acima não tem valor fiscal.</p>}
     {doc.state==='HISTORIC'&&<p>Venda anterior à integração. Confira a nota no emissor original.</p>}
     {doc.environment!=='off'&&!doc.connected&&<p>Emissor desta venda indisponível. Confira a configuração antes de prosseguir.</p>}
     {sale.delivery&&doc.connected&&<p>Envio de entregas pelo emissor da pizzaria.</p>}
     {doc.ref&&doc.connected&&<small>Referência {doc.ref}</small>}
     {doc.message&&<p>{doc.message}</p>}
     {doc.key&&<p>Nº {doc.number} · Série {doc.series}<br/>{doc.key}</p>}
     {canIssue&&hasCard&&<label>Tipo de cartão<select value={card} onChange={e=>{setCard(e.target.value);setReview(false)}}>
       <option value="">Selecione</option><option value="03">Crédito</option><option value="04">Débito</option>
     </select></label>}
     <div className="receipt-controls">
      {canIssue&&!review&&<button disabled={busy||(hasCard&&!card)} onClick={()=>setReview(true)}>Conferir emissão</button>}
      {review&&canIssue&&<>
       <p>Enviar venda #{sale.id} de {money(sale.total)} ao emissor em {doc.environment==='producao'?'produção':'homologação'} como consumidor não identificado?</p>
       <button disabled={busy} onClick={()=>setReview(false)}>Voltar</button>
       <button className="primary" disabled={busy} onClick={()=>process('issue')}>Confirmar emissão</button>
      </>}
      {doc.connected&&doc.state!=='NEW'&&<button disabled={busy} onClick={()=>process('consult')}>Consultar situação</button>}
      {doc.xml&&<button disabled={busy} onClick={()=>openFile('xml')}>Baixar XML</button>}
      {doc.danfe&&!doc.danfeUrl&&<button disabled={busy} onClick={()=>openFile('danfe')}>Obter DANFE</button>}
      {doc.danfeUrl&&<a href={doc.danfeUrl} target="_blank" rel="noreferrer">Abrir DANFE para imprimir ou salvar</a>}
     </div>
     {busy&&<p role="status">Consultando…</p>}
    </section>
    {createPortal(<pre className={'thermal-slip roll-'+width}>{lines.join('\n')}</pre>,document.body)}
   </>}
  </div>
 </section>;
}
