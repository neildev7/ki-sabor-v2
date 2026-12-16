import {useEffect,useMemo,useRef,useState} from 'react';
import {useNavigate,useSearchParams} from 'react-router-dom';
import {desks} from '../../lib/desk';
import {terms,productMatch} from '../../lib/menuSearch';
import api from '../../services/api';
import {Dialog,Icon,OvenLoading} from '../../components/House';
import PizzaConfigurator,{money} from '../../components/PizzaConfigurator';

export default function TableOrder({desk}){
 const [params]=useSearchParams();
 const navigate=useNavigate();
 const [table,setTable]=useState(params.get('mesa')||'');
 const [menu,setMenu]=useState(null);
 const [tables,setTables]=useState([]);
 const [category,setCategory]=useState('');
 const [query,setQuery]=useState('');
 const [selected,select]=useState(null);
 const [items,setItems]=useState([]);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [receipt,setReceipt]=useState(null);
 const key=useRef(null), checkout=useRef(null), search=useRef(null);
 useEffect(()=>{
  let active=true;
  Promise.all([api.get('/public/menu'),api.get('/staff/pdv/tables')])
   .then(([catalog,room])=>{
    if(!active)return;
    const allowed=room.data.tables.filter(t=>t.floor===desk);
    setTables(allowed);
    setTable(t=>allowed.some(x=>String(x.number)===t)?t:'');
    setMenu(catalog.data);
   }).catch(e=>{if(active)setError(e.message)});
  return ()=>{active=false};
 },[desk]);
 const categories=useMemo(()=>[...new Set(menu?.products.map(p=>p.category).filter(Boolean))],[menu]);
 const products=useMemo(()=>{
  const q=terms(query);
  return (menu?.products||[]).filter(p=>(!category||p.category===category)&&productMatch(p,q));
 },[menu,category,query]);
 const total=items.reduce((sum,item)=>sum+item.estimateCents,0);
 const count=items.reduce((sum,item)=>sum+item.quantity,0);
 function update(next){
  key.current=null;setItems(next);setError('');
 }
 function add(item){
  update([...items,item]);select(null);
  setQuery('');setCategory('');
  requestAnimationFrame(()=>{if(window.matchMedia('(max-width:760px)').matches)checkout.current?.scrollIntoView({block:'start'});else search.current?.focus()});
 }
 async function send(){
  if(busy||!items.length||!tables.some(t=>String(t.number)===table))return;
  setBusy(true);setError('');
  key.current??=crypto.randomUUID();
  try{
   const {data}=await api.post('/staff/pdv/assisted',{
    tableNumber:Number(table),
    items:items.map(({flavorIds,sliceCounts,sizeCode,quantity,crustId,notes,serviceTiming})=>
     ({flavorIds,sliceCounts,sizeCode,quantity,crustId,notes,serviceTiming}))
   },{headers:{'Idempotency-Key':key.current,'X-KS-Register':desk}});
   update([]);setReceipt(data);window.scrollTo(0,0);
  }catch(e){setError(e.message)}finally{setBusy(false)}
 }
 function leave(){
  if(!items.length||window.confirm('Descartar os itens deste pedido e voltar ao caixa?'))navigate('/caixa');
 }
 if(!menu)return error?<p role="alert">{error} <button className="house-link" onClick={()=>location.reload()}>Tentar novamente</button></p>:<OvenLoading>Abrindo o cardápio do salão…</OvenLoading>;
 if(receipt)return <main className="table-receipt">
  <p>{desks[desk]} · Mesa {table}</p>
  <h2 role="status">Pedido #{receipt.orderId} enviado à produção</h2>
  <p>Total de {money(receipt.totalCents)}</p>
  <button className="house-action" onClick={()=>navigate('/caixa',{replace:true})}>Voltar ao caixa</button>
 </main>;
 return <main className="table-order">
  <header>
   <button type="button" className="house-link" disabled={busy} onClick={leave}><Icon name="back"/>{desks[desk]}</button>
   <label>Mesa
    <select disabled={busy} value={table} onChange={e=>{setTable(e.target.value);key.current=null}}>
     <option value="">Escolha a mesa</option>
     {tables.map(t=><option key={t.id} value={t.number}>{t.number} · {Number(t.active_orders)?'Ocupada':'Livre'}</option>)}
    </select>
   </label>
  </header>
  <section className="table-catalog">
   <div className="table-search">
    <input ref={search} type="search" placeholder="Buscar sabor ou ingrediente" aria-label="Buscar no cardápio" value={query} onChange={e=>setQuery(e.target.value)}/>
    <select aria-label="Categoria" value={category} onChange={e=>{setCategory(e.target.value);setQuery('')}}>
     <option value="">Tudo</option>
     {categories.map(c=><option key={c} value={c}>{c}</option>)}
    </select>
   </div>
   <div className="table-products" key={category+':'+query}>
    {!products.length&&<p role="status">Nenhum produto encontrado.</p>}
    {products.map(p=><button key={p.id} disabled={busy} onClick={()=>select(p)} aria-haspopup="dialog">
     <span><strong>{p.name}</strong><small>{p.description}</small></span><b>{money(p.price_cents)}</b><Icon name="plus"/>
    </button>)}
   </div>
  </section>
  <section className="table-ticket" ref={checkout}>
   <h2>{table?'Mesa '+table:'Novo pedido'} <span>{count===1?'1 item':count+' itens'}</span></h2>
   {!items.length&&<p>Escolha os itens no cardápio.</p>}
   {items.map(i=><article key={i.key}>
    <strong>{i.quantity}× {i.flavorNames.join(' / ')}</strong><b>{money(i.estimateCents)}</b>
    {i.isPizza&&<small>{i.sizeName}{i.flavorNames.length>1?' · '+i.sliceCounts.join(' / ')+' fatias':''}{i.crustName?' · Borda de '+i.crustName:''}</small>}
    {i.isDrink&&<small>{i.serviceTiming==='NOW'?'Levar agora':'Junto com a pizza'}</small>}
    {i.notes&&<small>{i.notes}</small>}
    <button className="house-link" disabled={busy} onClick={()=>update(items.filter(x=>x.key!==i.key))}>Remover</button>
   </article>)}
   <button className="house-link pick-more" disabled={busy} onClick={()=>{search.current.focus();search.current.scrollIntoView({block:'center'})}}>Adicionar mais itens</button>
   <div className="table-total"><span>Total estimado</span><strong>{money(total)}</strong></div>
   {error&&<p role="alert" className="house-error">{error}</p>}
   <button className="house-action" disabled={!items.length||!table||busy} onClick={send}>
    {busy?'Enviando…':table?'Enviar pedido da mesa '+table:'Selecione uma mesa acima'}
   </button>
  </section>
  {selected&&<Dialog className="menu-dialog" label={'Personalizar '+selected.name} onClose={()=>select(null)}>
   <PizzaConfigurator product={selected} menu={menu} mode="table" onClose={()=>select(null)} onAdd={add}/>
  </Dialog>}
 </main>;
}
