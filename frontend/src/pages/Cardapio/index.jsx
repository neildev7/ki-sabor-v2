import {orderContext,clearDraft} from '../../lib/orderChannel.js';
import {useEffect,useState} from 'react';
import {useNavigate,useSearchParams} from 'react-router-dom';
import api from '../../services/api';
import PizzaConfigurator,{money} from '../../components/PizzaConfigurator.jsx';
import {MenuBook} from './MenuBook';
import {Dialog,Icon,OvenLoading} from '../../components/House';
import MenuConsultation from './MenuConsultation.jsx';

export default function Cardapio(){
 const navigate=useNavigate();
 const [searchParams]=useSearchParams();
 const {tableNumber,session,table,channel,valid,label,cartKey:CART_KEY}=orderContext();
 const [menu,setMenu]=useState({products:[],sizes:[],overrides:[],crusts:[],operation:{}});
 const [loading,setLoading]=useState(true),[error,setError]=useState(''),[selected,setSelected]=useState(null);
 const [cart,setCart]=useState(()=>{try{return JSON.parse(sessionStorage.getItem(CART_KEY)||'[]')}catch{return[]}});
 const [added,setAdded]=useState(null);
 useEffect(()=>{
  if(!added)return;
  const timer=setTimeout(()=>setAdded(null),2600);
  return ()=>clearTimeout(timer);
 },[added]);
 const orderingEnabled=menu.operation?.tableOrderEnabled===true;
 const requestedDirectOrder=searchParams.get('modo')==='celular';
 const directOrder=!table||(orderingEnabled&&requestedDirectOrder);
 useEffect(()=>{if(!valid){navigate('/',{replace:true});return;}api.get('/public/menu').then(({data})=>setMenu(data)).catch(e=>setError(e.message)).finally(()=>setLoading(false));},[navigate,tableNumber,session,valid]);
 useEffect(()=>{sessionStorage.setItem(CART_KEY,JSON.stringify(cart))},[cart]);
 const sum=cart.reduce((a,i)=>a+Number(i.unitEstimateCents)*Number(i.quantity),0);
 const count=cart.reduce((a,i)=>a+Number(i.quantity),0);
 if(!valid||((requestedDirectOrder||!table)&&loading))return <OvenLoading>Abrindo o cardápio…</OvenLoading>;
 if(!directOrder)return <MenuConsultation menu={menu} loading={loading} error={error} onRetry={()=>location.reload()} tableNumber={tableNumber} session={session}/>;
 const closed=channel==='PICKUP'&&!menu.operation?.pickupEnabled||channel==='DELIVERY'&&!menu.operation?.deliveryEnabled;
 return <MenuBook channelLabel={!table?label:null} menu={menu} tableNumber={tableNumber} onSelect={setSelected} loading={loading} error={error} onRetry={()=>location.reload()}>
  {closed&&!error&&<p className="entry-closed" role="status">{label} indisponível no momento. Você pode consultar os produtos e voltar mais tarde.</p>}
  {selected&&<Dialog className="menu-dialog" label={'Personalizar '+selected.name} onClose={()=>setSelected(null)}>
    <PizzaConfigurator key={selected.id} product={selected} menu={menu} allowTiming={table||channel==='DINE_IN'} onClose={()=>setSelected(null)}
      onAdd={item=>{if(channel==='DINE_IN')clearDraft();sessionStorage.removeItem(orderContext().idemKey);setCart(old=>[...old,item]);setAdded(item);setSelected(null)}}/>
  </Dialog>}
  {count>0&&<div className="menu-dock">
    {added&&<span className="item-added" role="status" key={added.id}><Icon name="check"/><span>{added.quantity}× {added.flavorNames.join(' / ')}{added.isPizza?' · '+added.sizeName:''} no pedido</span></span>}
    <div aria-live="polite" key={count} className="cart-count"><small>{count} {count===1?'item':'itens'}</small><strong>{money(sum)}</strong></div>
    <button className="house-action" disabled={closed} onClick={()=>navigate('/resumo-pedido')}><Icon name="bag"/>Ver pedido</button>
  </div>}
 </MenuBook>;
}
