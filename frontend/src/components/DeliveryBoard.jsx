import {pizzaSizeName} from '../lib/pizzaSizes.js';
import {Icon} from './House';
export {useDrinkLabels} from '../lib/useDrinkLabels';
import './DeliveryBoard.css';

function timing(value,name,drinks){
 if(value==='NOW')return 'Levar agora';
 if(drinks?.has(name))return 'Junto com a pizza';
 return 'Com o pedido';
}

export function ServiceItemList({items=[],drinks}){
 if(!items.length)return null;
 return <ul className="service-lines">{items.map(item=>{
  const served=item.service_status==='DELIVERED';
  const ready=item.service_status==='READY';
  return <li key={item.id}>
   <div><strong>{item.quantity}× {item.flavors}{item.size_code?' · '+pizzaSizeName(item.size_code):''}</strong>
    {item.crust_name&&<small>Borda de {item.crust_name}</small>}{item.notes&&<small>{item.notes}</small>}
   </div>
   <span className={served||ready?'served':''}>{served?'Entregue':<>
    {ready?'Pronto para levar':'Aguardando'}<small>{timing(item.service_timing,item.flavors,drinks)}</small>
   </>}</span>
  </li>;
 })}</ul>;
}

export function Arrivals({tables,onOpen,label}){
 return <div aria-live="polite">{tables.length>0&&<div className="arrival-strip">
  <Icon name="bell"/><strong>{tables.length===1?label:'Novos pedidos pelo QR'}</strong>
  {tables.map(n=><button key={n} type="button" onClick={()=>onOpen(n)}>Mesa {n}<Icon name="arrow"/></button>)}
 </div>}</div>;
}

export default function DeliveryBoard({compact=false,deliveries=[],drinks,busyId,onDeliver,onOpenTable,title,emptyLabel}){
 const pending=deliveries.filter(item=>item.status!=='DELIVERED');
 const ready=pending.filter(item=>item.status==='READY');
 const waiting=pending.filter(item=>item.status!=='READY');
 return <section className="service-board" aria-label={title}>
  <header>{!compact&&<h2>{title}</h2>}
   <span role="status">{ready.length} {ready.length===1?'pronto':'prontos'} · {waiting.length} aguardando</span>
  </header>
  {!pending.length?<p><Icon name="check"/>{emptyLabel}</p>:<div className="service-scroll">
   <table><thead><tr><th>Mesa</th><th>Item</th><th>Quando servir</th><th>Situação</th></tr></thead>
    <tbody>{[...ready,...waiting].map(item=>{
     const canServe=item.status==='READY';
     return <tr key={item.id} className={canServe?'can-serve':''}>
      <th scope="row"><button type="button" onClick={()=>onOpenTable(Number(item.tableNumber))}>Mesa {item.tableNumber}</button></th>
      <td><strong>{item.quantity}× {item.productName}{item.sizeCode?' · '+pizzaSizeName(item.sizeCode):''}</strong><small>Pedido #{item.orderId}</small></td>
      <td className={item.serviceTiming==='NOW'?'priority':''}><Icon name="clock"/>{timing(item.serviceTiming,item.productName,drinks)}</td>
      <td>{canServe?<button className="serve-btn" type="button" disabled={busyId!=null} onClick={()=>onDeliver(item.id)}>
       {busyId===item.id?'Confirmando…':'Confirmar entrega'}
      </button>:<span>{item.orderStatus==='EXPEDITION'?'Em conferência':'Aguardando preparo'}</span>}</td>
     </tr>
    })}</tbody>
   </table>
  </div>}
 </section>;
}
