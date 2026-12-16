import {useState} from 'react';
import DeliveryBoard from '../../components/DeliveryBoard';
import {money} from '../../components/PizzaConfigurator';
import {callTime} from '../../lib/serviceTime';
import {desks} from '../../lib/desk';

export default function Room({desk,tables,calls,deliveries,drinks,newOrders,loadingNumber,onOpen,busyId,onDeliver}){
 const [filter,setFilter]=useState('all');
 const [service,setService]=useState('all');
 const [search,setSearch]=useState('');
 const ready=new Set(deliveries.filter(d=>d.status==='READY').map(d=>Number(d.tableNumber)));
 const calling=new Set(calls.map(c=>Number(c.table_number)));
 const visible=tables.filter(t=>{
  const occupied=Number(t.active_orders)>0;
  return (filter==='all'||(filter==='busy'?occupied:!occupied))&&String(t.number).includes(search);
 });
 const jobs=deliveries.filter(d=>service==='all'||(service==='ready'?d.status==='READY':drinks.has(d.productName)));
 function jump(e){
  e.preventDefault();
  const target=visible.find(t=>Number(t.number)===Number(search))||(visible.length===1?visible[0]:null);
  if(target)onOpen(target.number);
 }
 return <div className="pos-room">
  <section className="floor-plan" aria-label={'Mesas do '+desks[desk]}>
   <div className="room-tools">
    <form role="search" onSubmit={jump}>
     <input type="search" value={search} inputMode="numeric" autoComplete="off" aria-label="Buscar mesa pelo número" placeholder="Nº da mesa" onChange={e=>setSearch(e.target.value.replace(/\D/g,'').slice(0,3))}/>
    </form>
    <div className="pos-filter" role="group" aria-label="Filtrar mesas">
     {[['all','Todas'],['busy','Ocupadas'],['free','Livres']].map(([key,label])=><button key={key} aria-pressed={filter===key} onClick={()=>{setSearch('');setFilter(key)}}>{label}</button>)}
    </div>
   </div>
   <div className="floor-grid">
    {visible.map(t=>{
     const n=Number(t.number),occupied=Number(t.active_orders)>0;
     const info=newOrders.includes(n)?'Novo QR':calling.has(n)?'Chamado':ready.has(n)?'Para levar':t.group_id?'Vinculada':occupied?t.active_orders+(Number(t.active_orders)===1?' pedido':' pedidos'):'Livre';
     const state=newOrders.includes(n)?'qr':calling.has(n)?'calling':ready.has(n)?'ready':occupied?'busy':'free';
     return <button type="button" key={n} data-state={state} onClick={()=>onOpen(n)} aria-haspopup="dialog"
      aria-busy={Number(loadingNumber)===n}
      aria-label={'Mesa '+n+', '+info+(occupied?', '+money(t.total_cents):'')}>
      <strong>{String(n).padStart(2,'0')}</strong>
      <span>{Number(loadingNumber)===n?'Abrindo…':info}</span>
      {occupied&&<b>{money(t.total_cents)}</b>}
     </button>;
    })}
   </div>
   {!visible.length&&<p role="status">Nenhuma mesa encontrada neste salão.</p>}
  </section>
  <aside className="floor-service" aria-label="Serviço do salão">
   {calls.length>0&&<section aria-label="Chamados abertos" className="room-calls">
    <h2>Chamados</h2>
    {calls.map(c=><button key={c.id} onClick={()=>onOpen(c.table_number)}>
      <strong>Mesa {c.table_number}</strong><span>{c.reason||'Atendimento'}</span>
      <time dateTime={c.created_at}>{callTime(c.created_at)}</time>
    </button>)}
   </section>}
   <div className="room-service-head">
    <h2>Para levar às mesas</h2>
    <select value={service} onChange={e=>setService(e.target.value)} aria-label="Filtrar entregas">
      <option value="all">Tudo</option><option value="ready">Prontos</option><option value="drinks">Bebidas</option>
    </select>
   </div>
   <DeliveryBoard compact drinks={drinks} deliveries={jobs} busyId={busyId} onDeliver={onDeliver} onOpenTable={onOpen}
     title="Para levar às mesas" emptyLabel={service==='ready'?'Nenhum item pronto.':service==='drinks'?'Nenhuma bebida pendente.':'Nenhuma entrega pendente.'}/>
  </aside>
 </div>;
}
