import {currentDesk} from '../../lib/desk';
import TableOrder from './TableOrder';
import {terms,productMatch} from '../../lib/menuSearch';
import {useEffect,useMemo,useRef,useState} from 'react';
import api from '../../services/api';
import PizzaConfigurator,{money} from '../../components/PizzaConfigurator.jsx';
import './NovoPedido.css';
import './NovoPedidoV9.css';
export default function NovoPedido(){
 const desk=currentDesk();
 return desk==='FRONT'?<CounterOrder/>:<TableOrder desk={desk}/>;
}
function CounterOrder(){
 const [menu,setMenu]=useState({products:[],sizes:[],overrides:[],crusts:[]});
 const [loading,setLoading]=useState(true),[error,setError]=useState(''),[message,setMessage]=useState(''),[sending,setSending]=useState(false);
 const [channel,setChannel]=useState('COUNTER'),[customerName,setCustomerName]=useState(''),[customerPhone,setCustomerPhone]=useState(''),[search,setSearch]=useState(''),[selected,setSelected]=useState(null),[items,setItems]=useState([]);
 const key=useRef(null);
 const editor=useRef(null),checkout=useRef(null),catalog=useRef(null);
 function reveal(section){
  if(window.matchMedia('(max-width:850px)').matches)requestAnimationFrame(()=>section.current?.scrollIntoView({block:'start'}));
 }
 useEffect(()=>{api.get('/public/menu').then(({data})=>setMenu(data)).catch(e=>setError(e.message)).finally(()=>setLoading(false));},[]);
 const filtered=useMemo(()=>{
   const query=terms(search);
   return menu.products.filter(product=>productMatch(product,query));
 },[menu.products,search]);
 const total=useMemo(()=>items.reduce((sum,i)=>sum+i.estimateCents,0),[items]);
 function addItem(item){reveal(checkout);setItems(old=>[...old,item]);setSelected(null);key.current=null;setError('');}
 function removeItem(id){setItems(old=>old.filter(i=>i.key!==id));key.current=null;}
 async function findCustomer(){const phone=customerPhone.replace(/\D/g,'');if(phone.length<10||phone.length>13)return setError('Informe DDD e telefone para buscar o cliente.');try{const {data}=await api.get(`/staff/pdv/customers/lookup?phone=${encodeURIComponent(phone)}`);if(data.customer){setCustomerName(data.customer.name);setMessage('Cliente encontrado.');setError('');}else{setMessage('');setError('Cliente não encontrado. Continue informando os dados manualmente.');}}catch(e){setError(e.message)}}
 async function submit(e){e.preventDefault();if(sending||!items.length)return;if(channel==='PHONE'&&(!customerName.trim()||customerPhone.replace(/\D/g,'').length<10))return setError('Pedidos por telefone exigem nome e número com DDD.');setSending(true);setError('');setMessage('');if(!key.current)key.current=crypto.randomUUID();try{
  const {data}=await api.post('/staff/pdv/counter-order',{channel,customerName:customerName.trim(),customerPhone:customerPhone.replace(/\D/g,''),items:items.map(i=>({flavorIds:i.flavorIds,sliceCounts:i.sliceCounts,sizeCode:i.sizeCode,quantity:i.quantity,crustId:i.crustId,notes:i.notes}))},{headers:{'Idempotency-Key':key.current}});
  setItems([]);key.current=null;setMessage(`Pedido #${data.orderId} confirmado. Produção avisada. Receba no caixa da frente. Total: ${money(data.totalCents)}.`);setCustomerName('');setCustomerPhone('');
 }catch(e){setError(e.message)}finally{setSending(false)}}
 return <div className="np-page np-v9">
 {error&&<div className="np-error" role="alert">{error}</div>}{message&&<div className="np-success" role="status">{message}</div>}
 {loading?<p>Buscando cardápio...</p>:<div className="np-v9-grid">
   <section ref={catalog} className="np-v9-panel np-v9-menu"><div className="np-v9-panel-head"><h3>01 · Produtos</h3><small>{filtered.length} opções</small></div><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar sabor ou ingrediente" aria-label="Buscar no cardápio" type="search"/><div className="np-v9-product-list">{filtered.map(p=><button key={p.id} type="button" aria-pressed={selected?.id===p.id} onClick={()=>{setSelected(p);reveal(editor)}} className={selected?.id===p.id?'selected':''}><span><strong>{p.name}</strong><small>{p.category}</small></span><b>{money(p.price_cents)}</b></button>)}{!filtered.length&&<p>Nenhum produto encontrado. Tente outro nome.</p>}</div></section>
   <section ref={editor} className="np-v9-panel np-v9-editor"><div className="np-v9-panel-head"><h3>02 · Personalização</h3></div>{selected?<PizzaConfigurator key={selected.id} product={selected} mode="cashier" menu={menu} onClose={()=>{setSelected(null);reveal(catalog)}} onAdd={addItem}/>:<div className="np-v9-select-product"><strong>Selecione um produto</strong><p>Escolha um dos produtos para definir tamanho, sabores e borda.</p></div>}</section>
   <section ref={checkout} className="np-v9-panel np-v9-checkout"><div className="np-v9-panel-head"><h3>03 · Conferência</h3><button type="button" className="house-link more-products" onClick={()=>reveal(catalog)}>Mais itens</button><small>{items.length} itens</small></div><form onSubmit={submit}><label>Tipo de atendimento<select value={channel} onChange={e=>{setChannel(e.target.value);key.current=null}}><option value="COUNTER">Balcão da frente</option><option value="PHONE">Telefone</option><option value="PICKUP">Retirada</option></select></label><label>Nome do cliente<input value={customerName} maxLength={120} onChange={e=>{setCustomerName(e.target.value);key.current=null}} placeholder={channel==='PHONE'?'Obrigatório para telefone':'Opcional'}/></label><label>Telefone com DDD<input value={customerPhone} inputMode="tel" maxLength={24} onChange={e=>{setCustomerPhone(e.target.value);key.current=null}} placeholder="DDD + número"/></label><button className="np-v9-lookup" type="button" onClick={findCustomer}>Consultar cadastro</button>
   <div className="np-v9-items">{items.length?items.map(i=><article key={i.key}><strong>{i.flavorNames.join(' / ')}</strong><small>{i.quantity}× {i.sizeName}{i.flavorNames.length>1?` · ${i.sliceCounts.join(' / ')} fatias`:''}{i.crustName?` · Borda: ${i.crustName}`:''}</small><div><b>{money(i.estimateCents)}</b><button type="button" onClick={()=>removeItem(i.key)}>Remover</button></div></article>):<p>Os produtos adicionados aparecerão aqui.</p>}</div><div className="np-v9-total"><span>Total estimado</span><strong>{money(total)}</strong></div><button className="np-primary" type="submit" disabled={!items.length||sending}>{sending?'Confirmando...':'Enviar pedido para produção'}</button></form></section>
 </div>}
 </div>;
}
