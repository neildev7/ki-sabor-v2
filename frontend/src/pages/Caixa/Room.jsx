import {useState} from 'react';
import PainelDeEntregas from '../../components/DeliveryBoard';
import {money as formatarReais} from '../../components/PizzaConfigurator';
import {callTime} from '../../lib/serviceTime';
import {desks as postos} from '../../lib/desk';

function Salao(
 {desk: posto,tables: mesas,calls: chamadas,deliveries: entregas,drinks: bebidas,newOrders: novosPedidos,loadingNumber,onOpen: aoAbrir,busyId,onDeliver}
) {
 const [filtro,definirFiltro]=useState('all');
 const [servico,setService]=useState('all');
 const [busca,definirBusca]=useState('');
 const pronto=new Set(entregas.filter(d=>d.status==='READY').map(d=>Number(d.tableNumber)));
 const calling=new Set(chamadas.map(c=>Number(c.table_number)));
 const visivel=mesas.filter(t=>{
  const occupied=Number(t.active_orders)>0;
  return (filtro==='all'||(filtro==='busy'?occupied:!occupied))&&String(t.number).includes(busca);
 });
 const jobs=entregas.filter(d=>servico==='all'||(servico==='ready'?d.status==='READY':bebidas.has(d.productName)));
 function jump(e){
  e.preventDefault();
  const alvo=visivel.find(t=>Number(t.number)===Number(busca))||(visivel.length===1?visivel[0]:null);
  if(alvo)aoAbrir(alvo.number);
 }
 return (
  <div className="pos-room">
   <section className="floor-plan" aria-label={'Mesas do '+postos[posto]}>
    <div className="room-tools">
     <form role="search" onSubmit={jump}>
      <input type="search" value={busca} inputMode="numeric" autoComplete="off" aria-label="Buscar mesa pelo número" placeholder="Nº da mesa" onChange={e=>definirBusca(e.target.value.replace(/\D/g,'').slice(0,3))}/>
     </form>
     <div className="pos-filter" role="group" aria-label="Filtrar mesas">
      {[['all','Todas'],['busy','Ocupadas'],['free','Livres']].map(([chave,rotulo])=><button key={chave} aria-pressed={filtro===chave} onClick={()=>{definirBusca('');definirFiltro(chave)}}>{rotulo}</button>)}
     </div>
    </div>
    <div className="floor-grid">
     {visivel.map(t=>{
      const n=Number(t.number),occupied=Number(t.active_orders)>0;
      const info=novosPedidos.includes(n)?'Novo QR':calling.has(n)?'Chamado':pronto.has(n)?'Para levar':t.group_id?'Vinculada':occupied?t.active_orders+(Number(t.active_orders)===1?' pedido':' pedidos'):'Livre';
      const estado=novosPedidos.includes(n)?'qr':calling.has(n)?'calling':pronto.has(n)?'ready':occupied?'busy':'free';
      return (
       <button type="button" key={n} data-state={estado} onClick={()=>aoAbrir(n)} aria-haspopup="dialog"
        aria-busy={Number(loadingNumber)===n}
        aria-label={'Mesa '+n+', '+info+(occupied?', '+formatarReais(t.total_cents):'')}>
        <strong>{String(n).padStart(2,'0')}</strong>
        <span>{Number(loadingNumber)===n?'Abrindo…':info}</span>
        {occupied&&<b>{formatarReais(t.total_cents)}</b>}
       </button>
      );
     })}
    </div>
    {!visivel.length&&<p role="status">Nenhuma mesa encontrada neste salão.</p>}
   </section>
   <aside className="floor-service" aria-label="Serviço do salão">
    {chamadas.length>0&&<section aria-label="Chamados abertos" className="room-calls">
     <h2>Chamados</h2>
     {chamadas.map(c=><button key={c.id} onClick={()=>aoAbrir(c.table_number)}>
       <strong>Mesa {c.table_number}</strong><span>{c.reason||'Atendimento'}</span>
       <time dateTime={c.created_at}>{callTime(c.created_at)}</time>
     </button>)}
    </section>}
    <div className="room-service-head">
     <h2>Para levar às mesas</h2>
     <select value={servico} onChange={e=>setService(e.target.value)} aria-label="Filtrar entregas">
       <option value="all">Tudo</option><option value="ready">Prontos</option><option value="drinks">Bebidas</option>
     </select>
    </div>
    <PainelDeEntregas compact drinks={bebidas} deliveries={jobs} busyId={busyId} onDeliver={onDeliver} onOpenTable={aoAbrir}
      title="Para levar às mesas" emptyLabel={servico==='ready'?'Nenhum item pronto.':servico==='drinks'?'Nenhuma bebida pendente.':'Nenhuma entrega pendente.'}/>
   </aside>
  </div>
 );
}

export { Salao as default };
