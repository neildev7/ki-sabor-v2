import {orderContext as contextoDoPedido,clearDraft as limparRascunho} from '../../lib/orderChannel.js';
import {useEffect,useState} from 'react';
import {useNavigate,useSearchParams} from 'react-router-dom';
import api from '../../services/api';
import ConfiguradorDePizza,{money as formatarReais} from '../../components/PizzaConfigurator.jsx';
import {MenuBook as LivroDoCardapio} from './MenuBook';
import {Dialog as CaixaDeDialogo,Icon as Icone,OvenLoading as CarregamentoForno} from '../../components/House';
import ConsultaDoCardapio from './MenuConsultation.jsx';

export default function Cardapio(){
 const navegar=useNavigate();
 const [searchParams]=useSearchParams();
 const {tableNumber: numeroMesa,session: sessao,table: mesa,channel: canal,valid: valido,label: rotulo,cartKey:CART_KEY}=contextoDoPedido();
 const [menu,definirCardapio]=useState({products:[],sizes:[],overrides:[],crusts:[],operation:{}});
 const [carregando,definirCarregamento]=useState(true),[erro,definirErro]=useState(''),[selecionado,definirSelecao]=useState(null);
 const [carrinho,setCart]=useState(()=>{try{return JSON.parse(sessionStorage.getItem(CART_KEY)||'[]')}catch{return[]}});
 const [added,setAdded]=useState(null);
 useEffect(()=>{
  if(!added)return;
  const temporizador=setTimeout(()=>setAdded(null),2600);
  return ()=>clearTimeout(temporizador);
 },[added]);
 const orderingEnabled=menu.operation?.tableOrderEnabled===true;
 const requestedDirectOrder=searchParams.get('modo')==='celular';
 const directOrder=!mesa||(orderingEnabled&&requestedDirectOrder);
 useEffect(()=>{if(!valido){navegar('/',{replace:true});return;}api.get('/public/menu').then(({data: dados})=>definirCardapio(dados)).catch(e=>definirErro(e.message)).finally(()=>definirCarregamento(false));},[navegar,numeroMesa,sessao,valido]);
 useEffect(()=>{sessionStorage.setItem(CART_KEY,JSON.stringify(carrinho))},[carrinho]);
 const soma=carrinho.reduce((a,i)=>a+Number(i.unitEstimateCents)*Number(i.quantity),0);
 const contagem=carrinho.reduce((a,i)=>a+Number(i.quantity),0);
 if(!valido||((requestedDirectOrder||!mesa)&&carregando))return <CarregamentoForno>Abrindo o cardápio…</CarregamentoForno>;
 if(!directOrder)return <ConsultaDoCardapio menu={menu} loading={carregando} error={erro} onRetry={()=>location.reload()} tableNumber={numeroMesa} session={sessao}/>;
 const fechado=canal==='PICKUP'&&!menu.operation?.pickupEnabled||canal==='DELIVERY'&&!menu.operation?.deliveryEnabled;
 return (
  <LivroDoCardapio channelLabel={!mesa?rotulo:null} menu={menu} tableNumber={numeroMesa} onSelect={definirSelecao} loading={carregando} error={erro} onRetry={()=>location.reload()}>
   {fechado&&!erro&&<p className="entry-closed" role="status">{rotulo} indisponível no momento. Você pode consultar os produtos e voltar mais tarde.</p>}
   {selecionado&&<CaixaDeDialogo className="menu-dialog" label={'Personalizar '+selecionado.name} onClose={()=>definirSelecao(null)}>
     <ConfiguradorDePizza key={selecionado.id} product={selecionado} menu={menu} allowTiming={mesa||canal==='DINE_IN'} onClose={()=>definirSelecao(null)}
       onAdd={item=>{if(canal==='DINE_IN')limparRascunho();sessionStorage.removeItem(contextoDoPedido().idemKey);setCart(anterior=>[...anterior,item]);setAdded(item);definirSelecao(null)}}/>
   </CaixaDeDialogo>}
   {contagem>0&&<div className="menu-dock">
     {added&&<span className="item-added" role="status" key={added.id}><Icone name="check"/><span>{added.quantity}× {added.flavorNames.join(' / ')}{added.isPizza?' · '+added.sizeName:''} no pedido</span></span>}
     <div aria-live="polite" key={contagem} className="cart-count"><small>{contagem} {contagem===1?'item':'itens'}</small><strong>{formatarReais(soma)}</strong></div>
     <button className="house-action" disabled={fechado} onClick={()=>navegar('/resumo-pedido')}><Icone name="bag"/>Ver pedido</button>
   </div>}
  </LivroDoCardapio>
 );
}
