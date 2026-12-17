import TableAccess from '../../components/TableAccess.jsx';
import ReceiptDesk from './ReceiptDesk';
import ServiceLine,{feeFor} from '../../components/ServiceLine';
import {belongs,currentDesk,desks} from '../../lib/desk';
import Cozinha from '../Cozinha';
import Expedicao from '../Expedicao';
import CourierDispatch from './CourierDispatch';
import ShiftDialog from './ShiftDialog';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import api from '../../services/api';
import {OvenLoading} from '../../components/House';
import {Link} from 'react-router-dom';
import Room from './Room';
import {ServiceItemList,Arrivals,useDrinkLabels} from '../../components/DeliveryBoard';
import './Caixa.css';
import './CaixaDelivery.css';
import './CaixaOrderDetails.css';
import './Room.css';

const money=(c)=>(Number(c||0)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const statusLabel={CONFIRMED:'Confirmado',PRODUCTION:'Em preparo',EXPEDITION:'Em conferência',RELEASED:'Liberado',DELIVERED:'Entregue',FINALIZED:'Pago',CANCELLED:'Cancelado'};

export default function Caixa({user}){
  const [desk,setDesk]=useState(currentDesk);
  const seenQR=useRef(new Map());
  function changeDesk(key){
    sessionStorage.setItem('ks_register',key);
    setDesk(key);
  }
  return <Register seenQR={seenQR} key={desk} desk={desk} changeDesk={changeDesk} user={user}/>;
}

function Register({desk,changeDesk,user,seenQR}){
  const front=desk==='FRONT';
  const [tab,setTab]=useState('tickets'),[drinkCount,setDrinkCount]=useState(0),[checkCount,setCheckCount]=useState(0),[routeCount,setRouteCount]=useState(0);
  const [action,setAction]=useState(null),[legacy,setLegacy]=useState([]);
  const headers=useMemo(()=>({'X-KS-Register':desk}),[desk]);
  const [calls,setCalls]=useState([]);
  const [syncError,setSyncError]=useState('');

  const [incoming,setIncoming]=useState([]);
  const [mesas,setMesas]=useState([]),[selecionada,setSelecionada]=useState(null),[detalhe,setDetalhe]=useState(null),[caixa,setCaixa]=useState({open:false}),[erro,setErro]=useState(''),[metodo,setMetodo]=useState('PIX'),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[history,setHistory]=useState(null),[balcao,setBalcao]=useState([]);
  const [deliveries,setDeliveries]=useState([]),[deliveryBusy,setDeliveryBusy]=useState(null),[newOrders,setNewOrders]=useState([]);
  const drinks=useDrinkLabels();
  const [lastReceipt,setLastReceipt]=useState(null);
  const [review,setReview]=useState(null);
  const [serviceError,setServiceError]=useState('');
  const [syncing,setSyncing]=useState(false);
  const deliveryId=useRef(0);
  const panel=useRef(null);
  const [initial,setInitial]=useState(true);
  const updateId=useRef(0);
  const detailRequest=useRef(0);


  const load=useCallback(async()=>{
    const request=++updateId.current;
    try{
      const [{data:cash},{data:jobs},service]=await Promise.all([
        api.get('/staff/pdv/cash',{headers}),
        api.get(front?'/staff/pdv/counter-ready':'/staff/pdv/tables'),
        front?null:api.get('/staff/pdv/calls')
      ]);
      if(request!==updateId.current)return;
      setCaixa(cash);
      if(front){setBalcao(jobs.orders||[]);setIncoming(jobs.incoming||[])}
      else{
        setMesas((jobs.tables||[]).filter(m=>m.floor===desk));
        setCalls((service.data.calls||[]).filter(c=>belongs(desk,c.table_number)));
      }
      setSyncError('');
    }catch(e){if(request===updateId.current)setSyncError(e.message)}finally{if(request===updateId.current)setInitial(false)}
  },[desk,front,headers]);
  const loadDeliveries=useCallback(async()=>{
    if(front)return;
    const request=++deliveryId.current;
    try{
      const {data}=await api.get('/staff/pdv/deliveries');
      if(request!==deliveryId.current)return;
      setDeliveries((data.items||[]).filter(d=>belongs(desk,d.tableNumber)));
      setServiceError('');
    }catch(e){if(request===deliveryId.current)setServiceError(e.message)}
  },[desk,front]);
  const cashHeaders=(token=crypto.randomUUID())=>({headers:{...headers,'X-KS-Shift':String(caixa.shift?.id),'Idempotency-Key':token}});
  function abrirCaixa(){setAction({type:'OPEN'})}
  function fecharCaixa(){setAction({type:'CLOSE',id:caixa.shift.id})}
  function caixaMovement(type){setAction({type,id:caixa.shift.id})}
  useEffect(()=>{load();loadDeliveries();const id=setInterval(()=>{load();loadDeliveries();},10000);return()=>clearInterval(id)},[load,loadDeliveries]);
  useEffect(()=>{
    // O aviso continua pendente ao trocar de salão até a abertura da mesa.
    const arrivals=[];
    for(const m of mesas){
      const n=Number(m.number), count=Number(m.qr_orders)||0;
      const seen=seenQR.current.get(n);
      if(seen==null||count<seen)seenQR.current.set(n,count);
      else if(count>seen)arrivals.push(n);
    }
    setNewOrders(arrivals);
  },[mesas,seenQR]);

  const readTable=useCallback(async(numero,quiet=false)=>{
    const request=++detailRequest.current;
    try {
      const {data}=await api.get(`/staff/pdv/table/${numero}`);
      if(request!==detailRequest.current)return;
      setDetalhe(data);
      if(!quiet){
        setErro('');
        seenQR.current.set(Number(numero),data.orders.filter(o=>o.channel==='TABLE'&&Number(o.table_id??data.table.id)===Number(data.table.id)).length);
        setNewOrders(old=>old.filter(n=>n!==Number(numero)));
      }
    }catch(e){if(request===detailRequest.current)setErro(e.message)}
  },[seenQR]);
  function abrirMesa(numero){
    if(busy||deliveryBusy!=null)return;
    setReview(null);setMetodo('PIX');setErro('');
    if(Number(selecionada)!==Number(numero))setDetalhe(null);
    setTab('tickets');setSelecionada(numero);
    return readTable(numero);
  }
  function closeDrawer(){
    detailRequest.current++;
    setDetalhe(null);setReview(null);
    setSelecionada(null);
  }
  useEffect(()=>{
    if(!selecionada)return;
    const id=setInterval(()=>readTable(selecionada,true),10000);
    return ()=>clearInterval(id);
  },[selecionada,readTable]);
  async function refreshDetail(){await Promise.all([load(),loadDeliveries(),selecionada?readTable(selecionada,true):null]);}
  async function manualRefresh(){
    setSyncing(true);
    try{await refreshDetail()}finally{setSyncing(false)}
  }
  async function mutar(path,body={},options){
    if(busy)return;
    setBusy(true);setErro('');setReview(null);
    try{await api.post(path,body,options);await refreshDetail()}
    catch(e){await refreshDetail();setErro(e.message)}
    finally{setBusy(false)}
  }
  async function deliverItem(id){setDeliveryBusy(id);setErro('');try{await api.post(`/staff/pdv/delivery-item/${id}/deliver`,{});setMessage('Item confirmado como entregue à mesa.');await Promise.all([load(),loadDeliveries(),selecionada?readTable(selecionada,true):Promise.resolve()])}catch(e){setErro(e.message||'Não foi possível confirmar a entrega do item.')}finally{setDeliveryBusy(null)}}
  async function verHistorico(){try{const {data}=await api.get('/staff/pdv/cash/history',{headers});setHistory(data.shifts);setLegacy(data.legacy||[]);setErro('')}catch(e){setErro(e.message)}}
  async function receberBalcao(order){if(!caixa.open)return setErro('Abra o caixa para receber.');if(!window.confirm(`Receber ${money(order.total_cents)} do pedido #${order.id} via ${metodo}?`))return;setBusy(true);setErro('');try{const {data}=await api.post('/staff/pdv/pay',{orderIds:[order.id],parts:[{method:metodo,amountCents:Number(order.total_cents)}]},cashHeaders());setLastReceipt(data.receiptId);await load();setMessage(`Pagamento do pedido #${order.id} registrado.`)}catch(e){setErro(e.message)}finally{setBusy(false)}}
  async function pagar(){
    if(busy||!review||!caixa.open||!payable.length||syncError)return;
    if(review.snapshot!==snapshot){setReview(null);setErro('A comanda mudou. Confira os valores novamente.');return}
    setBusy(true);setErro('');
    try{
      const {data}=await api.post('/staff/pdv/pay',{includeService,orderIds:payable.map(o=>o.id),parts:[{method:metodo,amountCents:payableTotal}]},cashHeaders(review.key));
      setLastReceipt(data.receiptId);
      setMessage('Mesa '+selecionada+' · Recebimento de '+money(payableTotal)+' registrado em '+methodLabel+'.');
      closeDrawer();
      await Promise.all([load(),loadDeliveries()]);
    }catch(e){await refreshDetail();setErro(e.message)}
    finally{setBusy(false)}
  }
  async function cancelar(order){const reason=window.prompt(`Motivo do cancelamento do pedido #${order.id}:`);if(!reason)return;await mutar(`/staff/pdv/order/${order.id}/cancel`,{reason})}


  const tabs=[['tickets',front?'Balcão':'Mesas',front?balcao.length+incoming.length:newOrders.length],
    ['drinks','Bebidas',drinkCount],['check','Conferência',checkCount],
    ...(front?[['riders','Motoboys',routeCount]]:[]),['receipts','Documentos'],['shift','Turno']];
  const payable=detalhe?.orders?.filter(o=>o.status==='DELIVERED')||[];
  const includeService=detalhe?.includeService===true;
  const subtotal=payable.reduce((s,o)=>s+Number(o.total_cents),0);

  const payableTotal=subtotal+feeFor(subtotal,includeService);
  function changeService(enabled){
    return mutar('/staff/pdv/table/'+selecionada+'/service',{includeService:enabled,orderIds:detalhe.orders.map(o=>o.id)}, {headers});
  }
  const snapshot=JSON.stringify([includeService,desk,caixa.shift?.id,selecionada,metodo,detalhe?.orders.map(o=>[o.id,o.status,o.total_cents])]);
  const reviewing=review?.snapshot===snapshot;
  const methodLabel={PIX:'Pix',CARD:'cartão',CASH:'dinheiro'}[metodo];
  const accountTotal=detalhe?.orders.reduce((sum,o)=>sum+Number(o.total_cents),0)||0;
  const panelOpen=Boolean(detalhe);
  useEffect(()=>{
    const el=panel.current;
    if(panelOpen&&!el?.open)el?.showModal();
    else if(!panelOpen&&el?.open)el.close();
  },[panelOpen]);
  if(initial)return <OvenLoading>Carregando mesas e caixa…</OvenLoading>;
  return <div className="caixa-container pos-desk">
    <section className="pos-toolbar">
      <label>Posto de caixa
        <select value={desk} disabled={busy||!!action||deliveryBusy!=null} onChange={e=>changeDesk(e.target.value)}>
          {Object.entries(desks).map(([key,name])=><option key={key} value={key}>{name}</option>)}
        </select>
      </label>
      <span className={'pos-status '+(caixa.open?'open':'')}>{syncError?'Falha ao atualizar':caixa.open?'Turno #'+caixa.shift.id+' aberto':'Caixa fechado'}</span>
      <div className="pos-summary">{front?balcao.length+' para retirar':mesas.filter(m=>m.active_orders>0).length+' de '+mesas.length+' mesas ocupadas'}</div>
      <button className="pos-reload" type="button" onClick={manualRefresh} disabled={syncing||busy}>{syncing?'Atualizando…':'Atualizar'}</button>
      <button className="pos-primary" disabled={busy||!!syncError} onClick={caixa.open?()=>setTab('shift'):abrirCaixa}>{caixa.open?'Ver turno':'Abrir caixa'}</button>
    </section>
    <nav className="pos-tabs" aria-label="Operação do caixa">{tabs.map(([key,label,n])=><button key={key} aria-pressed={tab===key} onClick={()=>{setTab(key);setErro('');refreshDetail()}}>{label}{n>0&&<b>{n}</b>}</button>)}</nav>
    {serviceError&&<p role="alert" className="house-error">Falha ao atualizar entregas. {serviceError}</p>}
    {syncError&&<p role="alert" className="house-error">{syncError}</p>}
    {action&&<ShiftDialog desk={desk} action={action} onCancel={()=>setAction(null)} onDone={async text=>{setMessage(text);setAction(null);setHistory(null);await load()}}/>}
    {erro&&<div className="caixa-alerta" role="alert">{erro}</div>}{message&&<div className="caixa-sucesso" role="status">{message}{lastReceipt&&message.includes('registrado')&&<button className="last-receipt" onClick={()=>{setTab('receipts');setMessage('')}}>Ver comprovante</button>}<button onClick={()=>setMessage('')} aria-label="Fechar aviso">×</button></div>}
    {!detalhe&&<Arrivals label="Novo pedido pelo QR" tables={newOrders} onOpen={abrirMesa}/>}
    <div hidden={tab!=='drinks'} className="station-app pos-sub"><Cozinha user={user} initialStation="BAR" desk={desk} onCount={setDrinkCount} onChange={refreshDetail}/></div>
    <div hidden={tab!=='check'} className="pos-sub"><Expedicao user={user} desk={desk} onCount={setCheckCount} onChange={refreshDetail}/></div>
    {front&&<div hidden={tab!=='riders'}><CourierDispatch shift={caixa.shift?.id} reload={load} onCount={setRouteCount}/></div>}
    {tab==='receipts'&&<ReceiptDesk desk={desk} initialId={lastReceipt}/>}
    <div hidden={tab!=='shift'}>
    <section className="caixa-financeiro"><div className="caixa-financeiro-title"><h2>{desks[desk]} <small className={caixa.open?'caixa-status-open':'caixa-status-closed'}>{caixa.open?'ABERTO':'FECHADO'}</small></h2><div className="caixa-title-actions"><button onClick={verHistorico}>Consultar fechamentos</button></div></div>
      {caixa.open?<><div className="caixa-resumo-grid"><div><small>Abertura</small><strong>{money(caixa.shift?.opening_cents)}</strong></div><div><small>Vendas em dinheiro</small><strong>{money(caixa.sales?.cash_sales)}</strong></div><div><small>PIX</small><strong>{money(caixa.sales?.pix_sales)}</strong></div><div><small>Cartão</small><strong>{money(caixa.sales?.card_sales)}</strong></div><div><small>Dinheiro esperado</small><strong>{money(caixa.expectedCents)}</strong></div></div>
        {!front&&<p>Serviço de 10% incluído nos recebimentos do turno <strong>{money(caixa.serviceCents)}</strong></p>}
        <div className="caixa-financeiro-actions"><button onClick={()=>caixaMovement('SUPPLY')} disabled={busy}>Registrar suprimento</button><button onClick={()=>caixaMovement('WITHDRAWAL')} disabled={busy}>Registrar sangria</button><button className="caixa-close-action" onClick={fecharCaixa} disabled={busy}>Fechar caixa</button></div>
        {caixa.movements?.length>0&&<details><summary>Movimentações recentes ({caixa.movements.length})</summary>{caixa.movements.map((m,i)=><div className="caixa-movement" key={`${m.created_at}-${i}`}><span>{m.type==='SUPPLY'?'Suprimento':m.type==='WITHDRAWAL'?'Sangria':'Acerto entregador'} · {m.reason}</span><strong>{money(m.amount_cents)}</strong></div>)}</details>}
      </>:<p>Caixa fechado. Abra o caixa para iniciar a operação financeira.</p>}
      {history&&<div className="caixa-history"><h3>Últimos fechamentos</h3>{history.length?history.map(s=><div key={s.id} className="caixa-movement"><span>#{s.id} · {new Date(s.opened_at).toLocaleDateString('pt-BR')} · {s.opened_by_name||'Operador'} · {s.status==='OPEN'?'Aberto':'Fechado'}</span><strong>{s.status==='CLOSED'?`Diferença: ${money(s.difference_cents)}`:'Em andamento'}</strong></div>):<p>Nenhum caixa registrado.</p>}{legacy.length>0&&<details><summary>Histórico anterior dos caixas</summary>{legacy.map(s=><p key={s.id}>#{s.id} · {new Date(s.closed_at).toLocaleDateString('pt-BR')} · Diferença {money(s.difference_cents)}</p>)}</details>}<button onClick={()=>setHistory(null)}>Ocultar histórico</button></div>}
    </section>
    </div>
    <main className="caixa-main" hidden={tab!=='tickets'}>
    {front?
    <section className="caixa-financeiro caixa-balcao"><h2>Balcão e retiradas</h2>
      {incoming.length>0&&<section className="site-incoming"><h3>Pedidos online em andamento</h3>
       {incoming.map(o=><div className="caixa-movement" key={o.id}>
        <span><strong>#{o.id} · {o.channel==='DELIVERY'?'Delivery':'Retirada'}</strong> · {o.entry_source==='WHATSAPP'?'WhatsApp':'Site'} · {o.customer_name}</span>
        <span>{{CONFIRMED:'Recebido',PRODUCTION:'Em preparo',EXPEDITION:'Em conferência'}[o.status]} · {money(o.total_cents)}</span>
       </div>)}
       <small>Após a liberação, encaminhe o delivery na aba Motoboys. As retiradas ficam disponíveis para pagamento aqui.</small>
      </section>}
      <p>Pedidos liberados para pagamento.</p>
      <div className="caixa-financeiro-actions">{[['PIX','PIX'],['CASH','Dinheiro'],['CARD','Cartão']].map(([id,title])=><button key={id} aria-pressed={metodo===id} className={metodo===id?'caixa-payment-active':''} onClick={()=>setMetodo(id)}>{title}</button>)}</div>
      {balcao.length?balcao.map(o=><div className="caixa-movement" key={o.id}><span><strong>#{o.id}</strong> · {o.entry_source==='WHATSAPP'?'WhatsApp · ':''}{o.customer_name||o.channel}</span><div><strong>{money(o.total_cents)}</strong> <button onClick={()=>receberBalcao(o)} disabled={!caixa.open||busy}>Receber</button></div></div>):<p>Não há pedidos de balcão aguardando pagamento.</p>}
    </section>
    :<Room desk={desk} tables={mesas} calls={calls} deliveries={deliveries}
      newOrders={newOrders} drinks={drinks} loadingNumber={!detalhe&&!erro?selecionada:null}
      onOpen={abrirMesa} busyId={deliveryBusy} onDeliver={deliverItem}/>}
    </main>

    <dialog ref={panel} className="drawer-overlay" aria-label={detalhe?'Comanda da mesa '+detalhe.table.number:'Comanda da mesa'} onCancel={e=>{e.preventDefault();if(!busy)closeDrawer()}} onClick={e=>{if(!busy&&e.target===e.currentTarget)closeDrawer()}}>
      <div className="drawer-painel aberto">{detalhe&&<><header className="drawer-header"><div className="drawer-header-titulos"><h2>Mesa {detalhe.table.number}</h2><span>{detalhe.groupTables.length>1?`Grupo: ${detalhe.groupTables.map(t=>t.number).join(', ')}`:desks[desk]}</span></div><button disabled={busy} autoFocus aria-label="Fechar painel da comanda" className="btn-fechar-drawer" onClick={()=>{closeDrawer()}}>×</button></header>
      <div className="drawer-conteudo">
        <TableAccess key={detalhe.table.number} number={detalhe.table.number}/>
        <div className="pos-account">
          <div><span>Consumo da mesa</span><strong>{money(accountTotal)}</strong></div>
          {!busy&&<Link className="house-action" to={'/novo-pedido?mesa='+selecionada}>Lançar pedido</Link>}
        </div>
        {detalhe.calls?.map(call=><div className="pos-call-row" key={call.id}>
          <div><strong>Mesa {call.table_number}</strong><p>{call.reason||'Atendimento solicitado'}</p></div>
          <button disabled={busy} onClick={()=>mutar('/staff/pdv/calls/'+call.id+'/resolve')}>Marcar atendido</button>
        </div>)}
        {erro&&<p role="alert" className="house-error">{erro}</p>}
        <Arrivals label="Novo pedido pelo QR" tables={newOrders.filter(n=>n!==Number(selecionada))} onOpen={abrirMesa}/>{!detalhe.orders.length?<div className="vazio-comanda">Esta mesa está livre.</div>:detalhe.orders.map(o=><article className="item-comanda-linha order-detailed" key={o.id}><div className="item-comanda-info"><strong>Pedido #{o.id} · {new Date(o.created_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</strong><span>{statusLabel[o.status]||o.status}</span><small>{o.channel==='TABLE'?'Pedido pelo QR do cliente':'Lançado pela equipe'}</small></div><strong className="item-preco">{money(o.total_cents)}</strong><div className="drawer-order-actions">{o.status==='RELEASED'&&<button onClick={()=>mutar(`/staff/pdv/order/${o.id}/deliver`)} disabled={busy}>Entregar pedido inteiro</button>}{['CONFIRMED','PRODUCTION'].includes(o.status)&&<button onClick={()=>mutar(`/staff/pdv/order/${o.id}/priority`)} disabled={busy}>Prioridade</button>}{['CONFIRMED','PRODUCTION','EXPEDITION','RELEASED'].includes(o.status)&&<button className="danger-soft" onClick={()=>cancelar(o)} disabled={busy}>Cancelar</button>}</div><ServiceItemList drinks={drinks} items={o.items}/></article>)}</div>
      {!payable.length&&!!accountTotal&&<footer className="drawer-footer">
        <ServiceLine subtotal={accountTotal} enabled={includeService} busy={busy||!!syncError} onChange={changeService}/>
        <div className="linha-total" aria-live="polite"><span>Total previsto</span><strong>{money(accountTotal+feeFor(accountTotal,includeService))}</strong></div>
      </footer>}
      {payable.length>0&&<footer className="drawer-footer">
        {payable.length<detalhe.orders.length&&<p>Somente os pedidos entregues entram neste pagamento.</p>}
        <ServiceLine subtotal={subtotal} enabled={includeService} busy={busy||!!syncError} onChange={changeService}/>
        <div className="linha-total" aria-live="polite"><span>Para receber</span><strong>{money(payableTotal)}</strong></div>
        {syncError?<p role="alert">Caixa sem atualização. Confira a conexão.</p>:!caixa.open?
         <button className="btn-encerrar-conta" onClick={()=>{closeDrawer();abrirCaixa()}}>Abrir caixa para receber</button>
        :reviewing?<div className="pos-confirm">
          <p>Mesa {selecionada} · {desks[desk]} · {methodLabel}</p>
          <button disabled={busy} className="house-link" onClick={()=>setReview(null)}>Voltar</button>
          <button disabled={busy} className="house-action" onClick={pagar}>{busy?'Registrando…':'Confirmar '+money(payableTotal)}</button>
        </div>:<>
          <div className="pagamento-opcoes">{[['PIX','Pix'],['CASH','Dinheiro'],['CARD','Cartão']].map(([id,label])=>
            <button key={id} aria-pressed={metodo===id} className={'btn-pagamento '+(metodo===id?'ativo':'')} onClick={()=>{setMetodo(id);setReview(null)}}>{label}</button>)}</div>
          <button disabled={busy} className="btn-encerrar-conta" onClick={()=>setReview({snapshot,key:crypto.randomUUID()})}>Conferir pagamento</button>
        </>}
      </footer>}
    </>}</div></dialog>
  </div>
}
