import {pizzaSizeName as nomeDoTamanhoDaPizza} from '../lib/pizzaSizes.js';
import {Icon as Icone} from './House';
export {useDrinkLabels} from '../lib/useDrinkLabels';
import './DeliveryBoard.css';

function timing(valor,nome,bebidas){
 if(valor==='NOW')return 'Levar agora';
 if(bebidas?.has(nome))return 'Junto com a pizza';
 return 'Com o pedido';
}

function ListaDeItensParaServir({items: itens=[],drinks: bebidas}) {
 if(!itens.length)return null;
 return (
  <ul className="service-lines">{itens.map(item=>{
   const served=item.service_status==='DELIVERED';
   const pronto=item.service_status==='READY';
   return (
    <li key={item.id}>
     <div><strong>{item.quantity}× {item.flavors}{item.size_code?' · '+nomeDoTamanhoDaPizza(item.size_code):''}</strong>
      {item.crust_name&&<small>Borda de {item.crust_name}</small>}{item.notes&&<small>{item.notes}</small>}
     </div>
     <span className={served||pronto?'served':''}>{served?'Entregue':<>
      {pronto?'Pronto para levar':'Aguardando'}<small>{timing(item.service_timing,item.flavors,bebidas)}</small>
     </>}</span>
    </li>
   );
  })}</ul>
 );
}

export { ListaDeItensParaServir as ServiceItemList };

export function Arrivals({tables: mesas,onOpen: aoAbrir,label: rotulo}){
 return (
  <div aria-live="polite">{mesas.length>0&&<div className="arrival-strip">
   <Icone name="bell"/><strong>{mesas.length===1?rotulo:'Novos pedidos pelo QR'}</strong>
   {mesas.map(n=><button key={n} type="button" onClick={()=>aoAbrir(n)}>Mesa {n}<Icone name="arrow"/></button>)}
  </div>}</div>
 );
}

function PainelDeEntregas(
 {compact=false,deliveries: entregas=[],drinks: bebidas,busyId,onDeliver,onOpenTable,title: titulo,emptyLabel}
) {
 const pendente=entregas.filter(item=>item.status!=='DELIVERED');
 const pronto=pendente.filter(item=>item.status==='READY');
 const waiting=pendente.filter(item=>item.status!=='READY');
 return (
  <section className="service-board" aria-label={titulo}>
   <header>{!compact&&<h2>{titulo}</h2>}
    <span role="status">{pronto.length} {pronto.length===1?'pronto':'prontos'} · {waiting.length} aguardando</span>
   </header>
   {!pendente.length?<p><Icone name="check"/>{emptyLabel}</p>:<div className="service-scroll">
    <table><thead><tr><th>Mesa</th><th>Item</th><th>Quando servir</th><th>Situação</th></tr></thead>
     <tbody>{[...pronto,...waiting].map(item=>{
      const canServe=item.status==='READY';
      return (
       <tr key={item.id} className={canServe?'can-serve':''}>
        <th scope="row"><button type="button" onClick={()=>onOpenTable(Number(item.tableNumber))}>Mesa {item.tableNumber}</button></th>
        <td><strong>{item.quantity}× {item.productName}{item.sizeCode?' · '+nomeDoTamanhoDaPizza(item.sizeCode):''}</strong><small>Pedido #{item.orderId}</small></td>
        <td className={item.serviceTiming==='NOW'?'priority':''}><Icone name="clock"/>{timing(item.serviceTiming,item.productName,bebidas)}</td>
        <td>{canServe?<button className="serve-btn" type="button" disabled={busyId!=null} onClick={()=>onDeliver(item.id)}>
         {busyId===item.id?'Confirmando…':'Confirmar entrega'}
        </button>:<span>{item.orderStatus==='EXPEDITION'?'Em conferência':'Aguardando preparo'}</span>}</td>
       </tr>
      );
     })}</tbody>
    </table>
   </div>}
  </section>
 );
}

export { PainelDeEntregas as default };
