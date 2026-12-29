import AcessoAMesa from '../../components/TableAccess.jsx';
import PostoDeComprovantes from './ReceiptDesk';
import {parseMoneyToCents} from '../../lib/money';
import ServiceLine,{feeFor} from '../../components/ServiceLine';
import {belongs as pertenceAoPosto,currentDesk as postoAtual,desks as postos} from '../../lib/desk';
import Cozinha from '../Cozinha';
import Expedicao from '../Expedicao';
import DespachoDeEntregas from './CourierDispatch';
import DialogoDeTurno from './ShiftDialog';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import api from '../../services/api';
import {OvenLoading as CarregamentoForno} from '../../components/House';
import {Link} from 'react-router-dom';
import Salao from './Room';
import {ServiceItemList as ListaDeItensParaServir,Arrivals,useDrinkLabels as usarRotulosDeBebidas} from '../../components/DeliveryBoard';
import './Caixa.css';
import './CaixaDelivery.css';
import './CaixaOrderDetails.css';
import './Room.css';

const formatarReais=(c)=>(Number(c||0)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const rotuloSituacao={CONFIRMED:'Confirmado',PRODUCTION:'Em preparo',EXPEDITION:'Em conferência',RELEASED:'Liberado',DELIVERED:'Entregue',FINALIZED:'Pago',CANCELLED:'Cancelado'};

export default function Caixa({user: usuario}){
  const [posto,setDesk]=useState(postoAtual);
  const seenQR=useRef(new Map());
  function changeDesk(chave){
    sessionStorage.setItem('ks_register',chave);
    setDesk(chave);
  }
  return <Register seenQR={seenQR} key={posto} desk={posto} changeDesk={changeDesk} user={usuario}/>;
}

function Register({desk: posto,changeDesk,user: usuario,seenQR}){
  const front=posto==='FRONT';
  const [aba,definirAba]=useState('tickets'),[drinkCount,setDrinkCount]=useState(0),[checkCount,setCheckCount]=useState(0),[routeCount,setRouteCount]=useState(0);
  const [acao,setAction]=useState(null),[legado,setLegacy]=useState([]);
  const cabecalhos=useMemo(()=>({'X-KS-Register':posto}),[posto]);
  const [chamadas,definirChamadas]=useState([]);
  const [syncError,setSyncError]=useState('');

  const [incoming,setIncoming]=useState([]);
  const [mesas,setMesas]=useState([]),[selecionada,setSelecionada]=useState(null),[detalhe,setDetalhe]=useState(null),[caixa,setCaixa]=useState({open:false}),[erro,setErro]=useState(''),[metodo,setMetodo]=useState('PIX'),[ocupado,definirOcupado]=useState(false),[mensagem,setMessage]=useState(''),[history,setHistory]=useState(null),[balcao,setBalcao]=useState([]);
  const [entregas,definirEntregas]=useState([]),[deliveryBusy,setDeliveryBusy]=useState(null),[novosPedidos,setNewOrders]=useState([]);
  const bebidas=usarRotulosDeBebidas();
  const [lastReceipt,setLastReceipt]=useState(null);
  const [revisao,setReview]=useState(null);
  const [valorRecebimento,setValorRecebimento]=useState('');
  const counterPaymentKey=useRef(null);
  const [serviceError,setServiceError]=useState('');
  const [syncing,setSyncing]=useState(false);
  const deliveryId=useRef(0);
  const panel=useRef(null);
  const [initial,setInitial]=useState(true);
  const updateId=useRef(0);
  const detailRequest=useRef(0);


  const carregar=useCallback(async()=>{
    const solicitar=++updateId.current;
    try{
      const [{data:cash},{data:jobs},servico]=await Promise.all([
        api.get('/staff/pdv/cash',{headers: cabecalhos}),
        api.get(front?'/staff/pdv/counter-ready':'/staff/pdv/tables'),
        front?null:api.get('/staff/pdv/calls')
      ]);
      if(solicitar!==updateId.current)return;
      setCaixa(cash);
      if(front){setBalcao(jobs.orders||[]);setIncoming(jobs.incoming||[])}
      else{
        setMesas((jobs.tables||[]).filter(m=>m.floor===posto));
        definirChamadas((servico.data.calls||[]).filter(c=>pertenceAoPosto(posto,c.table_number)));
      }
      setSyncError('');
    }catch(e){if(solicitar===updateId.current)setSyncError(e.message)}finally{if(solicitar===updateId.current)setInitial(false)}
  },[posto,front,cabecalhos]);
  const loadDeliveries=useCallback(async()=>{
    if(front)return;
    const solicitar=++deliveryId.current;
    try{
      const {data: dados}=await api.get('/staff/pdv/deliveries');
      if(solicitar!==deliveryId.current)return;
      definirEntregas((dados.items||[]).filter(d=>pertenceAoPosto(posto,d.tableNumber)));
      setServiceError('');
    }catch(e){if(solicitar===deliveryId.current)setServiceError(e.message)}
  },[posto,front]);
  const cashHeaders=(token=crypto.randomUUID())=>({headers:{...cabecalhos,'X-KS-Shift':String(caixa.shift?.id),'Idempotency-Key':token}});
  function abrirCaixa(){setAction({type:'OPEN'})}
  function fecharCaixa(){setAction({type:'CLOSE',id:caixa.shift.id})}
  function caixaMovement(tipo){setAction({type: tipo,id:caixa.shift.id})}
  useEffect(()=>{carregar();loadDeliveries();const id=setInterval(()=>{carregar();loadDeliveries();},10000);return()=>clearInterval(id)},[carregar,loadDeliveries]);
  useEffect(()=>{
    // O aviso continua pendente ao trocar de salão até a abertura da mesa.
    const arrivals=[];
    for(const m of mesas){
      const n=Number(m.number), contagem=Number(m.qr_orders)||0;
      const seen=seenQR.current.get(n);
      if(seen==null||contagem<seen)seenQR.current.set(n,contagem);
      else if(contagem>seen)arrivals.push(n);
    }
    setNewOrders(arrivals);
  },[mesas,seenQR]);

  const readTable=useCallback(async(numero,quiet=false)=>{
    const solicitar=++detailRequest.current;
    try {
      const {data: dados}=await api.get(`/staff/pdv/table/${numero}`);
      if(solicitar!==detailRequest.current)return;
      setDetalhe(dados);
      if(!quiet){
        setErro('');
        seenQR.current.set(Number(numero),dados.orders.filter(o=>o.channel==='TABLE'&&Number(o.table_id??dados.table.id)===Number(dados.table.id)).length);
        setNewOrders(anterior=>anterior.filter(n=>n!==Number(numero)));
      }
    }catch(e){if(solicitar===detailRequest.current)setErro(e.message)}
  },[seenQR]);
  function abrirMesa(numero){
    if(ocupado||deliveryBusy!=null)return;
    setReview(null);setMetodo('PIX');setErro('');
    if(Number(selecionada)!==Number(numero))setDetalhe(null);
    definirAba('tickets');setSelecionada(numero);
    return readTable(numero);
  }
  function closeDrawer(){
    detailRequest.current++;
    setDetalhe(null);setReview(null);setValorRecebimento('');
    setSelecionada(null);
  }
  useEffect(()=>{
    if(!selecionada)return;
    const id=setInterval(()=>readTable(selecionada,true),10000);
    return ()=>clearInterval(id);
  },[selecionada,readTable]);
  async function refreshDetail(){await Promise.all([carregar(),loadDeliveries(),selecionada?readTable(selecionada,true):null]);}
  async function manualRefresh(){
    setSyncing(true);
    try{await refreshDetail()}finally{setSyncing(false)}
  }
  async function mutar(caminho,corpo={},opcoes){
    if(ocupado)return;
    definirOcupado(true);setErro('');setReview(null);
    try{await api.post(caminho,corpo,opcoes);await refreshDetail()}
    catch(e){await refreshDetail();setErro(e.message)}
    finally{definirOcupado(false)}
  }
  async function deliverItem(id){setDeliveryBusy(id);setErro('');try{await api.post(`/staff/pdv/delivery-item/${id}/deliver`,{});setMessage('Item confirmado como entregue à mesa.');await Promise.all([carregar(),loadDeliveries(),selecionada?readTable(selecionada,true):Promise.resolve()])}catch(e){setErro(e.message||'Não foi possível confirmar a entrega do item.')}finally{setDeliveryBusy(null)}}
  async function verHistorico(){try{const {data: dados}=await api.get('/staff/pdv/cash/history',{headers: cabecalhos});setHistory(dados.shifts);setLegacy(dados.legacy||[]);setErro('')}catch(e){setErro(e.message)}}
  async function imprimirConferencia(id){
    try{const {data}=await api.post(`/staff/pdv/receipts/${id}/print-conference`,{},{headers:cabecalhos});return data.printed?' Conferência enviada à impressora.':' '+data.message;}
    catch{return ' Não foi possível confirmar a impressão. Confira a fila antes de reimprimir.';}
  }
  async function receberBalcao(pedido){
    if(!caixa.open)return setErro('Abra o caixa para receber.');
    const saldo=Number(pedido.total_cents)-Number(pedido.paid_cents||0);
    const entrada=window.prompt('Saldo '+formatarReais(saldo)+'. Informe o valor a receber (R$).',(saldo/100).toFixed(2).replace('.',','));
    if(entrada===null)return;
    const valor=parseMoneyToCents(entrada);
    if(!Number.isSafeInteger(valor)||valor<=0||valor>saldo)return setErro('Informe um valor positivo até o saldo.');
    if(!window.confirm('Receber '+formatarReais(valor)+' do pedido #'+pedido.id+' via '+metodo+'?'))return;
    const payload=JSON.stringify([pedido.id,valor,metodo]);
    if(counterPaymentKey.current?.payload!==payload)counterPaymentKey.current={payload,key:crypto.randomUUID()};
    definirOcupado(true);setErro('');
    try{
      const {data:dados}=await api.post('/staff/pdv/pay',{orderIds:[pedido.id],parts:[{method:metodo,amountCents:valor}]},cashHeaders(counterPaymentKey.current.key));
      counterPaymentKey.current=null;setLastReceipt(dados.receiptId);
      setMessage((dados.quitacao?'Quitação':'Recebimento parcial')+' do pedido #'+pedido.id+' registrado.'+await imprimirConferencia(dados.receiptId));
      await carregar();
    }catch(e){setErro(e.message)}finally{definirOcupado(false)}
  }
  async function pagar(){
    if(ocupado||!revisao||!caixa.open||!payable.length||syncError||!valorValido)return;
    if(revisao.snapshot!==snapshot){setReview(null);setErro('A comanda mudou. Confira os valores novamente.');return}
    definirOcupado(true);setErro('');
    try{
      const {data: dados}=await api.post('/staff/pdv/pay',{includeService: incluirServico,orderIds:payable.map(o=>o.id),parts:[{method:metodo,amountCents:valorAtual}]},cashHeaders(revisao.key));
      setLastReceipt(dados.receiptId);
      setMessage('Mesa '+selecionada+' · '+(dados.quitacao?'Quitação':'Recebimento parcial')+' de '+formatarReais(valorAtual)+' registrado em '+methodLabel+'.'+await imprimirConferencia(dados.receiptId));
      closeDrawer();
      await Promise.all([carregar(),loadDeliveries()]);
    }catch(e){await refreshDetail();setErro(e.message)}
    finally{definirOcupado(false)}
  }
  async function cancelar(pedido){const motivo=window.prompt(`Motivo do cancelamento do pedido #${pedido.id}:`);if(!motivo)return;await mutar(`/staff/pdv/order/${pedido.id}/cancel`,{reason: motivo})}


  const abas=[['tickets',front?'Balcão':'Mesas',front?balcao.length+incoming.length:novosPedidos.length],
    ['drinks','Bebidas',drinkCount],['check','Conferência',checkCount],
    ...(front?[['riders','Motoboys',routeCount]]:[]),['receipts','Documentos'],['shift','Turno']];
  const payable=detalhe?.orders?.filter(o=>o.status==='DELIVERED')||[];
  const incluirServico=detalhe?.includeService===true;
  const consumoOriginal=payable.reduce((s,o)=>s+Number(o.total_cents),0);
  const recebido=payable.reduce((s,o)=>s+Number(o.paid_cents||0),0);
  const subtotal=consumoOriginal-recebido;

  const payableTotal=subtotal+feeFor(consumoOriginal,incluirServico);
  const valorAtual=valorRecebimento.trim()?parseMoneyToCents(valorRecebimento):payableTotal;
  const valorValido=Number.isSafeInteger(valorAtual)&&valorAtual>0&&(valorAtual<=subtotal||valorAtual===payableTotal);
  function changeService(habilitado){
    return mutar('/staff/pdv/table/'+selecionada+'/service',{includeService:habilitado,orderIds:detalhe.orders.map(o=>o.id)}, {headers: cabecalhos});
  }
  const snapshot=JSON.stringify([incluirServico,posto,caixa.shift?.id,selecionada,metodo,valorAtual,detalhe?.orders.map(o=>[o.id,o.status,o.total_cents,o.paid_cents])]);
  const reviewing=revisao?.snapshot===snapshot;
  const methodLabel={PIX:'Pix',CARD:'cartão',CASH:'dinheiro'}[metodo];
  const accountTotal=detalhe?.orders.reduce((soma,o)=>soma+Number(o.total_cents),0)||0;
  const panelOpen=Boolean(detalhe);
  useEffect(()=>{
    const el=panel.current;
    if(panelOpen&&!el?.open)el?.showModal();
    else if(!panelOpen&&el?.open)el.close();
  },[panelOpen]);
  if(initial)return <CarregamentoForno>Carregando mesas e caixa…</CarregamentoForno>;
  return (
    <div className="caixa-container pos-desk">
      <section className="pos-toolbar">
        <label>Posto de caixa
          <select value={posto} disabled={ocupado||!!acao||deliveryBusy!=null} onChange={e=>changeDesk(e.target.value)}>
            {Object.entries(postos).map(([chave,nome])=><option key={chave} value={chave}>{nome}</option>)}
          </select>
        </label>
        <span className={'pos-status '+(caixa.open?'open':'')}>{syncError?'Falha ao atualizar':caixa.open?'Turno #'+caixa.shift.id+' aberto':'Caixa fechado'}</span>
        <div className="pos-summary">{front?balcao.length+' para retirar':mesas.filter(m=>m.active_orders>0).length+' de '+mesas.length+' mesas ocupadas'}</div>
        <button className="pos-reload" type="button" onClick={manualRefresh} disabled={syncing||ocupado}>{syncing?'Atualizando…':'Atualizar'}</button>
        <button className="pos-primary" disabled={ocupado||!!syncError} onClick={caixa.open?()=>definirAba('shift'):abrirCaixa}>{caixa.open?'Ver turno':'Abrir caixa'}</button>
      </section>
      <nav className="pos-tabs" aria-label="Operação do caixa">{abas.map(([chave,rotulo,n])=><button key={chave} aria-pressed={aba===chave} onClick={()=>{definirAba(chave);setErro('');refreshDetail()}}>{rotulo}{n>0&&<b>{n}</b>}</button>)}</nav>
      {serviceError&&<p role="alert" className="house-error">Falha ao atualizar entregas. {serviceError}</p>}
      {syncError&&<p role="alert" className="house-error">{syncError}</p>}
      {acao&&<DialogoDeTurno desk={posto} action={acao} onCancel={()=>setAction(null)} onDone={async texto=>{setMessage(texto);setAction(null);setHistory(null);await carregar()}}/>}
      {erro&&<div className="caixa-alerta" role="alert">{erro}</div>}{mensagem&&<div className="caixa-sucesso" role="status">{mensagem}{lastReceipt&&mensagem.includes('registrado')&&<button className="last-receipt" onClick={()=>{definirAba('receipts');setMessage('')}}>Ver comprovante</button>}<button onClick={()=>setMessage('')} aria-label="Fechar aviso">×</button></div>}
      {!detalhe&&<Arrivals label="Novo pedido pelo QR" tables={novosPedidos} onOpen={abrirMesa}/>}
      <div hidden={aba!=='drinks'} className="station-app pos-sub"><Cozinha user={usuario} initialStation="CASHIER" desk={posto} onCount={setDrinkCount} onChange={refreshDetail}/></div>
      <div hidden={aba!=='check'} className="pos-sub"><Expedicao user={usuario} desk={posto} onCount={setCheckCount} onChange={refreshDetail}/></div>
      {front&&<div hidden={aba!=='riders'}><DespachoDeEntregas shift={caixa.shift?.id} reload={carregar} onCount={setRouteCount}/></div>}
      {aba==='receipts'&&<PostoDeComprovantes desk={posto} initialId={lastReceipt}/>}
      <div hidden={aba!=='shift'}>
      <section className="caixa-financeiro"><div className="caixa-financeiro-title"><h2>{postos[posto]} <small className={caixa.open?'caixa-status-open':'caixa-status-closed'}>{caixa.open?'ABERTO':'FECHADO'}</small></h2><div className="caixa-title-actions"><button onClick={verHistorico}>Consultar fechamentos</button></div></div>
        {caixa.open?<><div className="caixa-resumo-grid"><div><small>Abertura</small><strong>{formatarReais(caixa.shift?.opening_cents)}</strong></div><div><small>Vendas em dinheiro</small><strong>{formatarReais(caixa.sales?.cash_sales)}</strong></div><div><small>PIX</small><strong>{formatarReais(caixa.sales?.pix_sales)}</strong></div><div><small>Cartão</small><strong>{formatarReais(caixa.sales?.card_sales)}</strong></div><div><small>Dinheiro esperado</small><strong>{formatarReais(caixa.expectedCents)}</strong></div></div>
          {!front&&<p>Serviço de 10% incluído nos recebimentos do turno <strong>{formatarReais(caixa.serviceCents)}</strong></p>}
          <div className="caixa-financeiro-actions"><button onClick={()=>caixaMovement('SUPPLY')} disabled={ocupado}>Registrar suprimento</button><button onClick={()=>caixaMovement('WITHDRAWAL')} disabled={ocupado}>Registrar sangria</button><button className="caixa-close-action" onClick={fecharCaixa} disabled={ocupado}>Fechar caixa</button></div>
          {caixa.movements?.length>0&&<details><summary>Movimentações recentes ({caixa.movements.length})</summary>{caixa.movements.map((m,i)=><div className="caixa-movement" key={`${m.created_at}-${i}`}><span>{m.type==='SUPPLY'?'Suprimento':m.type==='WITHDRAWAL'?'Sangria':'Acerto entregador'} · {m.reason}</span><strong>{formatarReais(m.amount_cents)}</strong></div>)}</details>}
        </>:<p>Caixa fechado. Abra o caixa para iniciar a operação financeira.</p>}
        {history&&<div className="caixa-history"><h3>Últimos fechamentos</h3>{history.length?history.map(s=><div key={s.id} className="caixa-movement"><span>#{s.id} · {new Date(s.opened_at).toLocaleDateString('pt-BR')} · {s.opened_by_name||'Operador'} · {s.status==='OPEN'?'Aberto':'Fechado'}</span><strong>{s.status==='CLOSED'?`Diferença: ${formatarReais(s.difference_cents)}`:'Em andamento'}</strong></div>):<p>Nenhum caixa registrado.</p>}{legado.length>0&&<details><summary>Histórico anterior dos caixas</summary>{legado.map(s=><p key={s.id}>#{s.id} · {new Date(s.closed_at).toLocaleDateString('pt-BR')} · Diferença {formatarReais(s.difference_cents)}</p>)}</details>}<button onClick={()=>setHistory(null)}>Ocultar histórico</button></div>}
      </section>
      </div>
      <main className="caixa-main" hidden={aba!=='tickets'}>
      {front?
      <section className="caixa-financeiro caixa-balcao"><h2>Balcão e retiradas</h2>
        {incoming.length>0&&<section className="site-incoming"><h3>Pedidos online em andamento</h3>
         {incoming.map(o=><div className="caixa-movement" key={o.id}>
          <span><strong>#{o.id} · {o.channel==='DELIVERY'?'Delivery':'Retirada'}</strong> · {o.entry_source==='WHATSAPP'?'WhatsApp':'Site'} · {o.customer_name}{o.customer_phone&&<> · <a href={'tel:'+o.customer_phone}>{o.customer_phone}</a></>}</span>
          <span>{{CONFIRMED:'Recebido',PRODUCTION:'Em preparo',EXPEDITION:'Em conferência'}[o.status]} · {formatarReais(o.total_cents)}</span>
         </div>)}
         <small>Após a liberação, encaminhe o delivery na aba Motoboys. As retiradas ficam disponíveis para pagamento aqui.</small>
        </section>}
        <p>Pedidos liberados para pagamento.</p>
        <div className="caixa-financeiro-actions">{[['PIX','PIX'],['CASH','Dinheiro'],['CARD','Cartão']].map(([id,titulo])=><button key={id} aria-pressed={metodo===id} className={metodo===id?'caixa-payment-active':''} onClick={()=>setMetodo(id)}>{titulo}</button>)}</div>
        {balcao.length?balcao.map(o=><div className="caixa-movement" key={o.id}><span><strong>#{o.id}</strong> · {o.entry_source==='WHATSAPP'?'WhatsApp · ':''}{o.customer_name||o.channel}{o.customer_phone&&<> · <a href={'tel:'+o.customer_phone}>{o.customer_phone}</a></>}</span><div><strong>Saldo {formatarReais(Number(o.total_cents)-Number(o.paid_cents||0))}</strong> <button onClick={()=>receberBalcao(o)} disabled={!caixa.open||ocupado}>Receber</button></div></div>):<p>Não há pedidos de balcão aguardando pagamento.</p>}
      </section>
      :<Salao desk={posto} tables={mesas} calls={chamadas} deliveries={entregas}
        newOrders={novosPedidos} drinks={bebidas} loadingNumber={!detalhe&&!erro?selecionada:null}
        onOpen={abrirMesa} busyId={deliveryBusy} onDeliver={deliverItem}/>}
      </main>

      <dialog ref={panel} className="drawer-overlay" aria-label={detalhe?'Comanda da mesa '+detalhe.table.number:'Comanda da mesa'} onCancel={e=>{e.preventDefault();if(!ocupado)closeDrawer()}} onClick={e=>{if(!ocupado&&e.target===e.currentTarget)closeDrawer()}}>
        <div className="drawer-painel aberto">{detalhe&&<><header className="drawer-header"><div className="drawer-header-titulos"><h2>Mesa {detalhe.table.number}</h2><span>{detalhe.groupTables.length>1?`Grupo: ${detalhe.groupTables.map(t=>t.number).join(', ')}`:postos[posto]}</span></div><button disabled={ocupado} autoFocus aria-label="Fechar painel da comanda" className="btn-fechar-drawer" onClick={()=>{closeDrawer()}}>×</button></header>
        <div className="drawer-conteudo">
          <AcessoAMesa key={detalhe.table.number} number={detalhe.table.number}/>
          <div className="pos-account">
            <div><span>Consumo da mesa</span><strong>{formatarReais(accountTotal)}</strong></div>
            {!ocupado&&<Link className="house-action" to={'/novo-pedido?mesa='+selecionada}>Lançar pedido</Link>}
          </div>
          {detalhe.calls?.map(chamada=><div className="pos-call-row" key={chamada.id}>
            <div><strong>Mesa {chamada.table_number}</strong><p>{chamada.reason||'Atendimento solicitado'}</p></div>
            <button disabled={ocupado} onClick={()=>mutar('/staff/pdv/calls/'+chamada.id+'/resolve')}>Marcar atendido</button>
          </div>)}
          {erro&&<p role="alert" className="house-error">{erro}</p>}
          <Arrivals label="Novo pedido pelo QR" tables={novosPedidos.filter(n=>n!==Number(selecionada))} onOpen={abrirMesa}/>{!detalhe.orders.length?<div className="vazio-comanda">Esta mesa está livre.</div>:detalhe.orders.map(o=><article className="item-comanda-linha order-detailed" key={o.id}><div className="item-comanda-info"><strong>Pedido #{o.id} · {new Date(o.created_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</strong><span>{rotuloSituacao[o.status]||o.status}</span><small>{o.channel==='TABLE'?'Pedido pelo QR do cliente':'Lançado pela equipe'}</small>{o.customer_name&&<small>{o.customer_name} · <a href={'tel:'+o.customer_phone}>{o.customer_phone}</a></small>}</div><strong className="item-preco">{formatarReais(o.total_cents)}</strong><div className="drawer-order-actions">{o.status==='RELEASED'&&<button onClick={()=>mutar(`/staff/pdv/order/${o.id}/deliver`)} disabled={ocupado}>Entregar pedido inteiro</button>}{['CONFIRMED','PRODUCTION'].includes(o.status)&&<button onClick={()=>mutar(`/staff/pdv/order/${o.id}/priority`)} disabled={ocupado}>Prioridade</button>}{['CONFIRMED','PRODUCTION','EXPEDITION','RELEASED'].includes(o.status)&&<button className="danger-soft" onClick={()=>cancelar(o)} disabled={ocupado}>Cancelar</button>}</div><ListaDeItensParaServir drinks={bebidas} items={o.items}/></article>)}</div>
        {!payable.length&&!!accountTotal&&<footer className="drawer-footer">
          <ServiceLine subtotal={accountTotal} enabled={incluirServico} busy={ocupado||!!syncError} onChange={changeService}/>
          <div className="linha-total" aria-live="polite"><span>Total previsto</span><strong>{formatarReais(accountTotal+feeFor(accountTotal,incluirServico))}</strong></div>
        </footer>}
        {payable.length>0&&<footer className="drawer-footer">
          {payable.length<detalhe.orders.length&&<p>Somente os pedidos entregues entram neste pagamento.</p>}
          <ServiceLine subtotal={consumoOriginal} enabled={incluirServico} busy={ocupado||!!syncError} onChange={changeService}/>
          <div className="linha-total"><span>Já recebido</span><strong>{formatarReais(recebido)}</strong></div>
          <div className="linha-total" aria-live="polite"><span>Saldo para quitar</span><strong>{formatarReais(payableTotal)}</strong></div>
          {syncError?<p role="alert">Caixa sem atualização. Confira a conexão.</p>:!caixa.open?
           <button className="btn-encerrar-conta" onClick={()=>{closeDrawer();abrirCaixa()}}>Abrir caixa para receber</button>
          :reviewing?<div className="pos-confirm">
            <p>Mesa {selecionada} · {postos[posto]} · {methodLabel}</p>
            <p>{valorAtual===payableTotal?'Quitação':'Recebimento parcial'}</p>
            <button disabled={ocupado} className="house-link" onClick={()=>setReview(null)}>Voltar</button>
            <button disabled={ocupado} className="house-action" onClick={pagar}>{ocupado?'Registrando…':'Confirmar '+formatarReais(valorAtual)}</button>
          </div>:<>
            <div className="pagamento-opcoes">{[['PIX','Pix'],['CASH','Dinheiro'],['CARD','Cartão']].map(([id,rotulo])=>
              <button key={id} aria-pressed={metodo===id} className={'btn-pagamento '+(metodo===id?'ativo':'')} onClick={()=>{setMetodo(id);setReview(null)}}>{rotulo}</button>)}</div>
            <label>Valor a receber (R$)
              <input inputMode="decimal" value={valorRecebimento} placeholder={(payableTotal/100).toFixed(2).replace('.',',')} onChange={e=>{setValorRecebimento(e.target.value);setReview(null)}}/>
            </label>
            <small>Deixe vazio para quitar. Em pagamento parcial, o serviço é cobrado na quitação.</small>
            {!valorValido&&<p role="alert">Informe um valor válido até o saldo de consumo ou o total de quitação.</p>}
            <button disabled={ocupado||!valorValido} className="btn-encerrar-conta" onClick={()=>setReview({snapshot,key:crypto.randomUUID()})}>Conferir pagamento</button>
          </>}
        </footer>}
      </>}</div></dialog>
    </div>
  );
}
