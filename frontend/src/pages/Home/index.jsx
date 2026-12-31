import {useEffect,useRef,useState} from 'react';
import {Link,useNavigate} from 'react-router-dom';
import api from '../../services/api';
import {Front as EntradaDaCasa,Icon as Icone,Choice as Opcao} from '../../components/House';
import {beginTable as iniciarAtendimentoNaMesa,readDraft as lerRascunho,clearDraft as limparRascunho,chooseChannel as escolherCanal} from '../../lib/orderChannel.js';
import './Entry.css';

function Inicio() {
 const go=useNavigate();
 const once=useRef(false);
 useEffect(()=>{
   const onHash=()=>{if(/^#(?:token=|visita=|[a-zA-Z0-9_-]{32,128}$)/.test(location.hash))location.reload()};
   window.addEventListener('hashchange',onHash);
   return ()=>window.removeEventListener('hashchange',onHash);
 },[]);
 const [ocupado,definirOcupado]=useState(false);
 const [erro,definirErro]=useState('');
 const [entrada,setEntry]=useState(null);
 const [rascunho,setDraft]=useState(null);
 const [boasVindas,setBoasVindas]=useState(()=>/^#(?:token=|visita=|[a-zA-Z0-9_-]{32,128}$)/.test(location.hash));
 const ultimo=sessionStorage.getItem('ks_last_order');
 const mesa=sessionStorage.getItem('ks_table_number');
 const hasVisit=mesa&&sessionStorage.getItem('ks_table_session')?.startsWith('v2.');
 async function verify(dadosPedido){
   if(ocupado)return;
   definirOcupado(true);
   definirErro('');
   try{
     const {data: dados}=await api.post('/public/table/session',dadosPedido);
     iniciarAtendimentoNaMesa(dados);
     const selection=await lerRascunho();
     if(selection.items.length){setDraft(selection);setEntry(dados.tableNumber)}
     else go('/atendimento-mesa',{replace:true});
   }catch(e){definirErro(e.message)}
   finally{definirOcupado(false)}
 }
 useEffect(()=>{
   if(once.current)return;
   once.current=true;
   const bruto=location.hash.slice(1);
   if(sessionStorage.getItem('ks_visit_ended')){
     sessionStorage.removeItem('ks_visit_ended');
     if(!bruto)definirErro('Esta visita terminou. Para abrir outra mesa, leia o QR na pizzaria.');
   }
   if(!bruto||bruto==='root'||bruto==='cardapio')return;
   history.replaceState({},'',location.pathname+location.search);
   if(bruto.startsWith('visita='))verify({pass:bruto.slice(7)});
   else verify({token:bruto.replace(/^token=/,'')});
 },[]);
 useEffect(()=>{if(!boasVindas)return;const timer=setTimeout(()=>setBoasVindas(false),3100);return()=>clearTimeout(timer)},[boasVindas]);
 function escolher(canal){
   escolherCanal(canal);
   go('/cardapio?modo=celular');
 }
 function resume(useDraft){
   if(useDraft){
     sessionStorage.setItem('ks_cart',JSON.stringify(rascunho.items));
     sessionStorage.setItem('ks_dine_in_review',rascunho.dineContactToken||'');
   }
   sessionStorage.removeItem('ks_cart_DINE_IN');
   sessionStorage.removeItem('ks_order_idem_DINE_IN');
   limparRascunho();
   go(useDraft?'/resumo-pedido':'/atendimento-mesa',{replace:true});
 }
 const mensagem=erro&&<p role="alert" className="house-error">{erro}</p>;
 return (
   <><EntradaDaCasa view="site" action={<Link to="/solucoes" className="house-link">Ver cardápio <Icone name="book"/></Link>}
     footer={<><Link className="house-link" to="/privacidade">Privacidade</Link><Link className="house-link" to="/login">Área da equipe</Link></>}>
     {entrada?<div className="entry-form">
      <span className="house-label">Mesa {entrada}</span><h1>Retomar seu pedido?</h1>
      <p>Você já escolheu {rascunho.items.reduce((n,p)=>n+p.quantity,0)} {rascunho.items.reduce((n,p)=>n+p.quantity,0)===1?'item':'itens'} neste aparelho. Confira antes de enviar.</p>
      <button className="house-action" onClick={()=>resume(true)}>Revisar pedido</button>
      <button className="house-link" onClick={()=>resume(false)}>Começar de novo</button>
     </div>:ocupado?<p role="status">Liberando sua mesa…</p>:<>
      <span className="house-label">Pedir pelo site</span>
      <h1>Como vai ser hoje?</h1>
      {mensagem}
      {hasVisit&&<Link className="entry-visit" to="/atendimento-mesa" onClick={()=>escolherCanal('TABLE')}>Voltar à mesa {mesa}<Icone name="arrow"/></Link>}
      <div className="entry-choices">
       <Opcao title="Retirar no balcão" icon="bag" onClick={()=>escolher('PICKUP')}>Acompanhe o preparo e pague ao retirar.</Opcao>
       <Opcao title="Comer na pizzaria" icon="slice" onClick={()=>escolher('DINE_IN')}>Escolha agora. Leia o QR da mesa e peça direto pelo celular.</Opcao>
       <Opcao title="Delivery" icon="pin" onClick={()=>escolher('DELIVERY')}>Consulte o frete para Lorena ou Canas.</Opcao>
      </div>
      {ultimo&&sessionStorage.getItem('ks_tracking')&&<Link to={'/status/'+ultimo} className="house-link entry-track">Acompanhar pedido #{ultimo}<Icone name="arrow"/></Link>}
     </>}
   </EntradaDaCasa>{boasVindas&&<div className="qr-welcome" role="status" aria-label="Ki-Sabor, desde 1994"><div className="qr-welcome-name">Ki-Sabor</div><div className="qr-welcome-since">Desde 1994</div></div>}</>
 );
}

export { Inicio as default };
