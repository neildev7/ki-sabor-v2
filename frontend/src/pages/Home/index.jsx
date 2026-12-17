import {useEffect,useRef,useState} from 'react';
import {Link,useNavigate} from 'react-router-dom';
import api from '../../services/api';
import {Front,Icon,Choice} from '../../components/House';
import {beginTable,readDraft,clearDraft,chooseChannel} from '../../lib/orderChannel.js';
import './Entry.css';

export default function Home(){
 const go=useNavigate();
 const once=useRef(false);
 useEffect(()=>{
   const onHash=()=>{if(/^#(?:token=|visita=|[a-zA-Z0-9_-]{32,128}$)/.test(location.hash))location.reload()};
   window.addEventListener('hashchange',onHash);
   return ()=>window.removeEventListener('hashchange',onHash);
 },[]);
 const [proof,setProof]=useState(null);
 const [code,setCode]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [entry,setEntry]=useState(null);
 const [draft,setDraft]=useState([]);
 const last=sessionStorage.getItem('ks_last_order');
 const table=sessionStorage.getItem('ks_table_number');
 const hasVisit=table&&sessionStorage.getItem('ks_table_session')?.startsWith('v2.');
 async function verify(payload){
   if(busy)return;
   setBusy(true);
   setError('');
   try{
     const {data}=await api.post('/public/table/session',payload);
     if(data.needsPresence){
       setProof({token:payload.token,number:data.tableNumber});
       return;
     }
     beginTable(data);
     const selection=await readDraft();
     if(selection.length){setDraft(selection);setEntry(data.tableNumber)}
     else go('/atendimento-mesa',{replace:true});
   }catch(e){setError(e.message)}
   finally{setBusy(false)}
 }
 useEffect(()=>{
   if(once.current)return;
   once.current=true;
   const raw=location.hash.slice(1);
   if(sessionStorage.getItem('ks_visit_ended')){
     sessionStorage.removeItem('ks_visit_ended');
     if(!raw)setError('Esta visita terminou. Para abrir outra mesa, leia o QR na pizzaria.');
   }
   if(!raw||raw==='root'||raw==='cardapio')return;
   history.replaceState({},'',location.pathname+location.search);
   if(raw.startsWith('visita='))verify({pass:raw.slice(7)});
   else verify({token:raw.replace(/^token=/,'')});
 },[]);
 function choose(channel){
   chooseChannel(channel);
   go('/cardapio?modo=celular');
 }
 function resume(useDraft){
   if(useDraft)sessionStorage.setItem('ks_cart',JSON.stringify(draft));
   sessionStorage.removeItem('ks_cart_DINE_IN');
   sessionStorage.removeItem('ks_order_idem_DINE_IN');
   clearDraft();
   go(useDraft?'/resumo-pedido':'/atendimento-mesa',{replace:true});
 }
 const message=error&&<p role="alert" className="house-error">{error}</p>;
 return <Front view="site" action={<Link to="/solucoes" className="house-link">Ver cardápio <Icon name="book"/></Link>}
   footer={<><Link className="house-link" to="/privacidade">Privacidade</Link><Link className="house-link" to="/login">Área da equipe</Link></>}>
   {entry?<div className="entry-form">
    <span className="house-label">Mesa {entry}</span><h1>Retomar seu pedido?</h1>
    <p>Você já escolheu {draft.reduce((n,p)=>n+p.quantity,0)} {draft.reduce((n,p)=>n+p.quantity,0)===1?'item':'itens'} neste aparelho. Confira antes de enviar.</p>
    <button className="house-action" onClick={()=>resume(true)}>Revisar pedido</button>
    <button className="house-link" onClick={()=>resume(false)}>Começar de novo</button>
   </div>:proof?<form className="entry-form" onSubmit={e=>{e.preventDefault();verify({token:proof.token,code})}}>
    <span className="house-label">Mesa {proof.number}</span><h1>Confirme sua mesa</h1>
    <p>Peça ao garçom a liberação deste celular. Digite os seis números que ele mostrar aqui na mesa.</p>
    <label>Liberação da mesa<input className="entry-pin" inputMode="numeric" autoComplete="off" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,''))}/></label>
    {message}
    <button className="house-action" disabled={busy||code.length!==6}>{busy?'Conferindo…':'Abrir mesa'}</button>
    <button type="button" className="house-link" onClick={()=>{setProof(null);setError('')}} disabled={busy}>Voltar ao site</button>
   </form>:busy?<p role="status">Conferindo sua mesa…</p>:<>
    <span className="house-label">Pedir pelo site</span>
    <h1>Como vai ser hoje?</h1>
    {message}
    {hasVisit&&<Link className="entry-visit" to="/atendimento-mesa" onClick={()=>chooseChannel('TABLE')}>Voltar à mesa {table}<Icon name="arrow"/></Link>}
    <div className="entry-choices">
     <Choice title="Retirar no balcão" icon="bag" onClick={()=>choose('PICKUP')}>Acompanhe o preparo e pague ao retirar.</Choice>
     <Choice title="Comer na pizzaria" icon="slice" onClick={()=>choose('DINE_IN')}>Escolha agora. Na mesa, leia o QR e confirme com a equipe.</Choice>
     <Choice title="Delivery" icon="pin" onClick={()=>choose('DELIVERY')}>Consulte o frete para Lorena ou Canas.</Choice>
    </div>
    {last&&sessionStorage.getItem('ks_tracking')&&<Link to={'/status/'+last} className="house-link entry-track">Acompanhar pedido #{last}<Icon name="arrow"/></Link>}
   </>}
 </Front>;
}
