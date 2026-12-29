import {useState,useEffect,useRef} from 'react';
import {createPortal} from 'react-dom';
import api from '../../services/api';
import {desks as postos} from '../../lib/desk';
import {receiptLines as linhasDoComprovante,ticketPDF as gerarPdfDoComprovante,money as formatarReais} from './ticket';
import './ReceiptDesk.css';

const rotulo={HISTORIC:'Recebimento anterior',NEW:'NFC-e não enviada',PROCESSING:'Aguardando retorno',CONTINGENCY:'Em contingência, pendente de autorização',AUTHORIZED:'NFC-e autorizada',REJECTED:'NFC-e rejeitada',DENIED:'Uso da NFC-e denegado',CANCELLED:'NFC-e cancelada'};
const status=d=>d.environment==='homologacao'?'Teste • '+rotulo[d.state]:rotulo[d.state]||rotulo.HISTORIC;
const base='/staff/pdv/receipts';
function download(dados,nome){
 const link=document.createElement('a');
 link.href=URL.createObjectURL(dados);link.download=nome;
 document.body.appendChild(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}

function PostoDeComprovantes({desk: posto,initialId}) {
 const [carregando,definirCarregamento]=useState(true);
 const [list,setList]=useState([]),[more,setMore]=useState(false);
 const [selecionado,pick]=useState(initialId||null),[documento,setDoc]=useState(null);
 const [erro,definirErro]=useState(''),[ocupado,definirOcupado]=useState(false);
 const [largura,setWidth]=useState(80),[copiar,setCopy]=useState('Via do consumidor');
 const [card,setCard]=useState(''),[revisao,setReview]=useState(false);
 const [recarregar,bump]=useState(0);
 const pagina=useRef(null);
 const cabecalhos={'X-KS-Register':posto};
 useEffect(()=>{
  let live=true;
  definirCarregamento(true);
  const opcoes={headers:{'X-KS-Register':posto}};
  api.get(base,opcoes).then(({data: dados})=>{
   if(!live)return;
   setList(dados.receipts);setMore(dados.more);
   pick(prev=>prev||dados.receipts[0]?.id||null);
  }).catch(e=>{if(live)definirErro(e.message)}).finally(()=>{if(live)definirCarregamento(false)});
  return ()=>{live=false};
 },[posto,recarregar]);
 useEffect(()=>{
  let live=true;
  setDoc(null);setReview(false);setCard('');definirErro('');
  if(selecionado)api.get(base+'/'+selecionado,{headers:{'X-KS-Register':posto}})
    .then(({data: dados})=>{if(live)setDoc(dados)})
    .catch(e=>{if(live)definirErro(e.message)});
  return ()=>{live=false};
 },[selecionado,posto,recarregar]);
 async function run(fn){
  if(ocupado)return;
  definirOcupado(true);definirErro('');
  try{await fn()}catch(e){definirErro(e.message||'Falha ao consultar o documento.')}
  finally{definirOcupado(false)}
 }
 function process(acao){
  run(async()=>{
   try{
    const {data: dados}=await api.post(base+'/'+selecionado+'/fiscal',{action: acao,cardType:card},{headers: cabecalhos});
    setDoc(dados);setList(anterior=>anterior.map(d=>d.id===selecionado?{...d,state:dados.state}:d));
   }catch(e){
    const {data: dados}=await api.get(base+'/'+selecionado,{headers: cabecalhos});setDoc(dados);setList(anterior=>anterior.map(d=>d.id===selecionado?{...d,state:dados.state}:d));throw e;
   }finally{setReview(false)}
  });
 }
 function older(){
  run(async()=>{
   const {data: dados}=await api.get(base+'?before='+list.at(-1).id,{headers: cabecalhos});
   setList(anterior=>[...anterior,...dados.receipts]);setMore(dados.more);
  });
 }
 async function openFile(formato){
  await run(async()=>{
   const {data: dados}=await api.get(base+'/'+selecionado+'/file?format='+formato,{headers: cabecalhos});
   if(formato==='xml')download(new Blob([dados],{type:'application/xml'}),documento.key+'.xml');
   else setDoc(prev=>({...prev,danfeUrl:dados.url}));
  });
 }
 const venda=documento?.sale;
 const lines=venda?linhasDoComprovante(venda,postos[posto],largura,copiar):[];
 const canIssue=documento?.connected&&!venda.delivery&&['NEW','REJECTED'].includes(documento.state);
 const hasCard=venda?.payments.some(p=>p.method==='CARD');
 return (
  <section className="receipt-desk" aria-label="Documentos do caixa">
   <div className="receipt-list">
    <header><h2>Recebimentos</h2><button disabled={ocupado} onClick={()=>{pick(null);bump(v=>v+1)}}>Atualizar</button></header>
    {carregando&&<p role="status">Consultando recebimentos…</p>}
    {!carregando&&!list.length&&!erro&&<p>Os comprovantes aparecem aqui após o pagamento.</p>}
    <div className="receipt-scroll">
     {list.map(r=><button disabled={ocupado} type="button" key={r.id} aria-pressed={selecionado===r.id}
      onClick={()=>{pick(r.id);if(window.innerWidth<760)pagina.current?.scrollIntoView({block:'start'})}}>
      <b>#{r.id} · {new Date(r.createdAt).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})}</b>
      <strong>{formatarReais(r.total)}</strong><small>{status(r)}</small>
     </button>)}
     {more&&<button disabled={ocupado} onClick={older}>Ver anteriores</button>}
    </div>
   </div>
   <div className="receipt-detail" ref={pagina}>
    {erro&&<p className="house-error" role="alert">{erro}</p>}
    {venda&&<>
     <h2>Comprovante #{venda.id}</h2>
     <div className="receipt-controls">
      <label>Bobina<select value={largura} onChange={e=>setWidth(Number(e.target.value))}><option value={80}>80 mm</option><option value={58}>58 mm</option></select></label>
      <label>Via<select value={copiar} onChange={e=>setCopy(e.target.value)}>
        <option>Via do consumidor</option><option>Via do estabelecimento</option>
      </select></label>
     </div>
     <pre className="ticket-preview">{lines.join('\n')}</pre>
     <div className="receipt-controls">
      <button className="primary" onClick={()=>window.print()}>Imprimir comprovante</button>
      <button disabled={ocupado} onClick={()=>run(async()=>{const {data}=await api.post(base+'/'+selecionado+'/print-conference',{},{headers:cabecalhos});if(!data.printed)definirErro(data.message);})}>Imprimir conferência na PRINTID</button>
      <button onClick={()=>download(gerarPdfDoComprovante(lines,largura),'comprovante-'+venda.id+'-'+largura+'mm.pdf')}>Baixar PDF</button>
     </div>
     <section className="receipt-fiscal">
      <h3>Nota fiscal do consumidor</h3>
      <strong role="status">{status(documento)}</strong>
      {documento.environment==='homologacao'&&<p>Ambiente de teste. Sem validade fiscal.</p>}
      {documento.environment==='off'&&documento.state!=='HISTORIC'&&<p>Emissor não configurado para esta venda. O comprovante acima não tem valor fiscal.</p>}
      {documento.state==='HISTORIC'&&<p>Venda anterior à integração. Confira a nota no emissor original.</p>}
      {documento.environment!=='off'&&!documento.connected&&<p>Emissor desta venda indisponível. Confira a configuração antes de prosseguir.</p>}
      {venda.delivery&&documento.connected&&<p>Envio de entregas pelo emissor da pizzaria.</p>}
      {documento.ref&&documento.connected&&<small>Referência {documento.ref}</small>}
      {documento.message&&<p>{documento.message}</p>}
      {documento.key&&<p>Nº {documento.number} · Série {documento.series}<br/>{documento.key}</p>}
      {canIssue&&hasCard&&<label>Tipo de cartão<select value={card} onChange={e=>{setCard(e.target.value);setReview(false)}}>
        <option value="">Selecione</option><option value="03">Crédito</option><option value="04">Débito</option>
      </select></label>}
      <div className="receipt-controls">
       {canIssue&&!revisao&&<button disabled={ocupado||(hasCard&&!card)} onClick={()=>setReview(true)}>Conferir emissão</button>}
       {revisao&&canIssue&&<>
        <p>Enviar venda #{venda.id} de {formatarReais(venda.total)} ao emissor em {documento.environment==='producao'?'produção':'homologação'} como consumidor não identificado?</p>
        <button disabled={ocupado} onClick={()=>setReview(false)}>Voltar</button>
        <button className="primary" disabled={ocupado} onClick={()=>process('issue')}>Confirmar emissão</button>
       </>}
       {documento.connected&&documento.state!=='NEW'&&<button disabled={ocupado} onClick={()=>process('consult')}>Consultar situação</button>}
       {documento.xml&&<button disabled={ocupado} onClick={()=>openFile('xml')}>Baixar XML</button>}
       {documento.danfe&&!documento.danfeUrl&&<button disabled={ocupado} onClick={()=>openFile('danfe')}>Obter DANFE</button>}
       {documento.danfeUrl&&<a href={documento.danfeUrl} target="_blank" rel="noreferrer">Abrir DANFE para imprimir ou salvar</a>}
      </div>
      {ocupado&&<p role="status">Consultando…</p>}
     </section>
     {createPortal(<pre className={'thermal-slip roll-'+largura}>{lines.join('\n')}</pre>,document.body)}
    </>}
   </div>
  </section>
 );
}

export { PostoDeComprovantes as default };
