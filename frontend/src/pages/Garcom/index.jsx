import TableAccess from '../../components/TableAccess.jsx';
import {belongs} from '../../lib/desk';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import PizzaConfigurator, { money } from '../../components/PizzaConfigurator';
import {terms,productMatch} from '../../lib/menuSearch';
import { loadWaiterDraft, saveWaiterDraft } from '../../lib/offlineDraft';
import DeliveryBoard,{ServiceItemList,Arrivals,useDrinkLabels} from '../../components/DeliveryBoard';
import {Brand,Dialog} from '../../components/House';
import './Garcom.css';
import './GarcomOrderDetails.css';
import '../../components/WorkerLogout.css';

const STATUS = {
  CONFIRMED: 'Recebido',
  PRODUCTION: 'Em preparo',
  EXPEDITION: 'Em conferência',
  RELEASED: 'Pronto para entregar',
  DELIVERED: 'Entregue',
};
function TableStatus({ table, newQr }) {
  const orders = Number(table.active_orders || 0);
  if (newQr) return <span className="waiter-table-state new-qr">Novo QR</span>;
  if (!orders) return <span className="waiter-table-state free">Livre</span>;
  return <span className="waiter-table-state busy">{orders} <span className="waiter-count-text">pedido{orders === 1 ? '' : 's'}</span><span className="waiter-count-short" aria-hidden="true">ped.</span></span>;
}

export default function Garcom({ user }) {
  const navigate = useNavigate();
  const requestKey = useRef(null);
  const knownQrOrderCounts = useRef(new Map());
  const [floor,setFloor]=useState(()=>sessionStorage.getItem('ks_waiter_floor')||'');
  function chooseFloor(value){
    if(!belongs(value,selectedTable)&&selectedTable){
      if(items.length)return setError('Envie o pedido em edição ou remova os itens antes de trocar de salão.');
      detailRequest.current++;setLoadingTable(false);setSelectedTable(null);setDetail(null);
    }
    sessionStorage.setItem('ks_waiter_floor',value);
    setFloor(value);setTableSearch('');
  }
  const [tables, setTables] = useState([]);
  const [calls, setCalls] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [menu, setMenu] = useState({ products: [], sizes: [], overrides: [], crusts: [] });
  const [selectedTable, setSelectedTable] = useState(null);
  const [detail, setDetail] = useState(null);
  const [items, setItems] = useState([]);
  const [product, setProduct] = useState(null);
  const [search, setSearch] = useState('');
  const [tableSearch, setTableSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingTable, setLoadingTable] = useState(false);
  const [sending, setSending] = useState(false);
  const [online, setOnline] = useState(() => typeof navigator !== 'undefined' && navigator.onLine);
  const [draftReady, setDraftReady] = useState(false);
  const [intentKey, setIntentKey] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [deliveryBusy, setDeliveryBusy] = useState(null);
  const [newQrOrders, setNewQrOrders] = useState([]);

  const drinks=useDrinkLabels(menu.products);
  const detailRequest=useRef(0);
  const tableHeading=useRef(null);
  function openTable(number){
    if(items.length && number!==selectedTable){
      setError('O pedido da mesa '+selectedTable+' está em edição. Envie ou remova os itens antes de trocar de mesa.');
      return false;
    }
    setNewQrOrders(old=>old.filter(n=>n!==number));
    if(number===selectedTable)refreshTable(number);
    else {setDetail(null);setSelectedTable(number)}
    if(window.matchMedia('(max-width:930px)').matches){
      requestAnimationFrame(()=>tableHeading.current?.scrollIntoView({block:'start'}));
    }
    return true;
  }
  const refresh = useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) setLoading(true);
    try {
      const [tableResult, callResult, menuResult, deliveryResult] = await Promise.all([
        api.get('/staff/pdv/tables'),
        api.get('/staff/pdv/calls'),
        api.get('/public/menu'),
        api.get('/staff/pdv/deliveries'),
      ]);
      const tableRows=tableResult.data.tables||[];
      const previous=knownQrOrderCounts.current;
      const arrived=tableRows.filter((table)=>previous.size&&Number(table.qr_orders)>Number(previous.get(Number(table.number))||0)).map((table)=>Number(table.number));
      if(arrived.length){setNewQrOrders((old)=>Array.from(new Set([...old,...arrived])));}
      knownQrOrderCounts.current=new Map(tableRows.map((table)=>[Number(table.number),Number(table.qr_orders)||0]));
      setTables(tableRows);
      setCalls(callResult.data.calls || []);
      setMenu(menuResult.data || { products: [], sizes: [], overrides: [], crusts: [] });
      setDeliveries(deliveryResult.data.items || []);
      setError('');
    } catch (reason) {
      setError(reason.message || 'Não foi possível atualizar a estação.');
    } finally { setLoading(false); }
  }, []);

  const refreshTable = useCallback(async (tableNumber,quiet=false) => {
    if (!tableNumber) return;
    const request=++detailRequest.current;
    if(!quiet)setLoadingTable(true);
    try {
      const { data } = await api.get(`/staff/pdv/table/${tableNumber}`);
      if(request!==detailRequest.current)return;
      setDetail(data);
      if(!quiet)setError('');
    } catch (reason) {
      if(request!==detailRequest.current)return;
      if(!quiet)setDetail(null);
      setError(reason.message || 'Não foi possível abrir a comanda.');
    } finally { if(request===detailRequest.current)setLoadingTable(false); }
  }, []);

  useEffect(() => {
    refresh();
    const refreshTimer = setInterval(() => refresh({ quiet: true }), 15000);
    const onlineHandler = () => { setOnline(true); setNotice('Conexão restaurada. Revise e envie os itens salvos.'); refresh({ quiet: true }); };
    const offlineHandler = () => { setOnline(false); setNotice('Sem conexão. O rascunho continua salvo neste dispositivo, mas ainda não chegou à cozinha.'); };
    window.addEventListener('online', onlineHandler);
    window.addEventListener('offline', offlineHandler);
    return () => { clearInterval(refreshTimer); window.removeEventListener('online', onlineHandler); window.removeEventListener('offline', offlineHandler); };
  }, [refresh]);

  useEffect(() => {
    let active = true;
    loadWaiterDraft(user.id).then((draft) => {
      if (!active) return;
      if(draft.tableNumber&&!belongs(sessionStorage.getItem('ks_waiter_floor'),draft.tableNumber)){
        sessionStorage.removeItem('ks_waiter_floor');setFloor('');
      }
      setSelectedTable(draft.tableNumber || null);
      setItems(draft.items || []);
      setIntentKey(draft.intentKey || null);
      requestKey.current = draft.intentKey || null;
      setDraftReady(true);
      if (draft.items?.length) setNotice('Rascunho recuperado deste dispositivo. Revise-o antes de enviar.');
    });
    return () => { active = false; };
  }, []);

  useEffect(()=>{
    if(!selectedTable){setDetail(null);return}
    refreshTable(selectedTable);
    const timer=setInterval(()=>refreshTable(selectedTable,true),15000);
    return ()=>{clearInterval(timer);detailRequest.current++};
  },[selectedTable,refreshTable]);
  useEffect(() => {
    if (!draftReady) return;
    saveWaiterDraft({ tableNumber: selectedTable, items, intentKey },user.id).catch(() => {
      setNotice('Não foi possível atualizar o rascunho local. Mantenha esta tela aberta até confirmar o pedido.');
    });
  }, [draftReady, intentKey, items, selectedTable]);

  const floorDeliveries=deliveries.filter(d=>belongs(floor,d.tableNumber));
  const filteredTables = useMemo(() => tables.filter((table) => belongs(floor,table.number)&&String(table.number).includes(tableSearch.trim())), [tables, tableSearch,floor]);
  const filteredProducts = useMemo(()=>{
    const query=terms(search);
    return menu.products.filter(product=>productMatch(product,query));
  },[menu.products,search]);
  const editCart=useRef(null);
  const menuStart=useRef(null);
  const total = useMemo(() => items.reduce((sum, item) => sum + Number(item.estimateCents || 0), 0), [items]);

  function addItem(item) {
    setItems((old) => [...old, item]);
    setProduct(null);
    requestKey.current = null;
    setNotice(`${item.flavorNames.join(' / ')} no rascunho. Revise antes de enviar.`);
  }
  function removeItem(key) { setNotice('Item removido do rascunho.'); setItems((old) => old.filter((item) => item.key !== key)); requestKey.current = null; }
  async function resolveCall(id) {
    try {
      await api.post(`/staff/pdv/calls/${id}/resolve`);
      setCalls((current) => current.filter((call) => Number(call.id) !== Number(id)));
      setNotice('Chamado marcado como atendido.');
    } catch (reason) { setError(reason.message || 'Não foi possível concluir o chamado.'); }
  }
  async function deliverOrder(id) {
    setSending(true);
    try {
      await api.post(`/staff/pdv/order/${id}/deliver`);
      setNotice(`Pedido #${id} confirmado como entregue.`);
      await Promise.all([refresh({ quiet: true }), refreshTable(selectedTable)]);
    } catch (reason) { setError(reason.message || 'Não foi possível confirmar a entrega.'); }
    finally { setSending(false); }
  }
  async function deliverItem(id) {
    setDeliveryBusy(id);
    setError('');
    try {
      await api.post(`/staff/pdv/delivery-item/${id}/deliver`, {});
      setNotice('Item confirmado como entregue à mesa.');
      await Promise.all([refresh({ quiet: true }), selectedTable ? refreshTable(selectedTable) : Promise.resolve()]);
    } catch (reason) { setError(reason.message || 'Não foi possível confirmar a entrega do item.'); }
    finally { setDeliveryBusy(null); }
  }
  async function sendOrder() {
    if (!selectedTable || !items.length || sending) return;
    if (!online) { setNotice('O pedido permanece salvo somente neste dispositivo. Conecte-se para enviá-lo à cozinha.'); return; }
    setSending(true); setError('');
    const key = intentKey || crypto.randomUUID();
    if (!intentKey) setIntentKey(key);
    requestKey.current = key;
    try {
      const { data } = await api.post('/staff/pdv/assisted', {
        tableNumber: selectedTable,
        items: items.map((item) => ({ flavorIds: item.flavorIds, sliceCounts: item.sliceCounts, sizeCode: item.sizeCode, quantity: item.quantity, crustId: item.crustId, notes: item.notes, serviceTiming:item.serviceTiming })),
      }, { headers: { 'Idempotency-Key': key } });
      setItems([]); setIntentKey(null); requestKey.current = null;
      setNotice(`Pedido #${data.orderId} confirmado. A produção foi notificada.`);
      await Promise.all([refresh({ quiet: true }), refreshTable(selectedTable)]);
    } catch (reason) { setError(reason.message || 'O pedido não foi enviado. Revise a conexão e tente novamente.'); }
    finally { setSending(false); }
  }
  async function exit() {
    try{await api.post('/auth/logout',{})}catch(e){if(e.status!==401){window.alert('Não foi possível encerrar a sessão. Confira a conexão e tente sair novamente.');return;}}
    await saveWaiterDraft({items:[]},user.id).catch(()=>{});
    api.clearCsrf();
    navigate('/login', { replace: true });
  }

  return <main className="waiter-app">
    <a className="skip-link" href="#waiter-main">Ir para o atendimento</a>
    <header className="waiter-header">
      <Brand/><strong className="waiter-station">Garçom</strong>
      <div className="waiter-header-right"><span className={`waiter-connection ${online ? 'online' : 'offline'}`}><i/>{online ? 'Conectado' : 'Sem conexão'}</span><span className="waiter-user">{user?.name || 'Garçom'}</span><button type="button" className="worker-logout" onClick={exit}>Sair</button></div>
    </header>
    {(error || notice) && <div className="waiter-messages">{error && <div className="waiter-message error" role="alert">{error}<button type="button" onClick={() => setError('')} aria-label="Fechar erro">×</button></div>}{notice && <div className="waiter-message notice" role="status">{notice}<button type="button" onClick={() => setNotice('')} aria-label="Fechar aviso">×</button></div>}</div>}
    <Arrivals label="Novo pedido pelo QR" tables={newQrOrders.filter(n=>belongs(floor,n))} onOpen={openTable}/>
    <div className="waiter-layout" id="waiter-main">
      <aside className="waiter-tables-panel" aria-label="Mesas">
        <div className="waiter-panel-title"><div><h1>Mesas</h1></div><button type="button" title="Atualizar mesas" onClick={() => refresh()} disabled={loading}>Atualizar</button></div>
        <div className="ks-floor-tabs" role="group" aria-label="Filtrar por salão">{[['','Todos'],['LOWER','De baixo'],['UPPER','De cima']].map(([value,name])=><button type="button" key={value} aria-pressed={floor===value} onClick={()=>chooseFloor(value)}>{name}</button>)}</div>
        <label className="waiter-search"><span>Buscar mesa</span><input type="search" inputMode="numeric" value={tableSearch} onChange={(event) => setTableSearch(event.target.value.replace(/\D/g, ''))} placeholder="Número da mesa" /></label>
        <div className="waiter-call-list" aria-label="Chamados abertos">{calls.filter(c=>belongs(floor,c.table_number)).map((call) => <button className="waiter-call" type="button" key={call.id} onClick={() => { if(openTable(Number(call.table_number)))resolveCall(call.id); }}><span>Mesa {call.table_number}</span><small>{call.reason || 'Atendimento'}</small></button>)}</div>
        {floorDeliveries.length>0&&<a href="#servico-mesas" className="waiter-service-link">Ver itens para levar às mesas</a>}
        <div className="waiter-table-grid" key={floor}>{loading ? <p className="waiter-loading">Carregando mesas…</p> : !filteredTables.length?<p className="waiter-muted" role="status">Nenhuma mesa encontrada.</p>:filteredTables.map((table) => <button type="button" key={table.number} aria-pressed={selectedTable===Number(table.number)} onClick={() => openTable(Number(table.number))} className={`waiter-table ${selectedTable === Number(table.number) ? 'selected' : ''} ${Number(table.active_orders) ? 'occupied' : ''} ${newQrOrders.includes(Number(table.number))?'new-qr':''}`}><strong>{table.number}</strong><TableStatus table={table} newQr={newQrOrders.includes(Number(table.number))}/></button>)}</div>
      </aside>

      <section id="servico-mesas" tabIndex={-1} className="waiter-workspace" aria-live="polite">
        <DeliveryBoard deliveries={floorDeliveries} busyId={deliveryBusy} onDeliver={deliverItem} drinks={drinks} onOpenTable={openTable} title="Itens para levar às mesas" emptyLabel="Nenhum item aguardando entrega no salão."/>
        {!selectedTable ? <div className="waiter-empty"><h2>Selecione uma mesa</h2><p>Toque no número para abrir a comanda.</p></div> : <>
          <div ref={tableHeading} className="waiter-table-heading"><div><span>MESA {selectedTable}</span><h2>{loadingTable ? 'Carregando comanda…' : detail?.orders?.length ? 'Comanda em andamento' : 'Pronta para atendimento'}</h2></div><button type="button" onClick={() => refreshTable(selectedTable)} disabled={loadingTable}>Atualizar comanda</button></div>
          <TableAccess key={selectedTable} number={selectedTable}/>
          {detail && <section className="waiter-order-history"><div className="waiter-section-head"><h3>Pedidos desta mesa</h3><small>{detail.groupTables?.length > 1 ? `Comanda unida: ${detail.groupTables.map((table) => table.number).join(', ')}` : 'Comanda individual'}</small></div>{detail.orders?.length ? detail.orders.map((order) => <article key={order.id} className="waiter-order-row"><div><strong>Pedido #{order.id}</strong><span className={`waiter-order-status status-${String(order.status).toLowerCase()}`}>{STATUS[order.status] || order.status}</span><small className="waiter-order-origin">{order.channel==='TABLE'?'Pedido pelo QR do cliente':'Lançado pela equipe'}</small></div><div><b>{money(order.total_cents)}</b>{order.status === 'RELEASED' && <button type="button" onClick={() => deliverOrder(order.id)} disabled={sending}>Entregar pedido inteiro</button>}</div><ServiceItemList drinks={drinks} items={order.items}/></article>) : <p className="waiter-muted">Nenhum pedido ativo. Adicione os itens abaixo para iniciar a comanda.</p>}</section>}
          <section ref={menuStart} className="waiter-menu"><div className="waiter-section-head"><div><h3>Adicionar ao pedido</h3><small>Escolha um produto para personalizar.</small></div>{items.length?<button type="button" className="waiter-jump" onClick={()=>editCart.current?.scrollIntoView({block:'start'})}>Revisar · {money(total)}</button>:<span>{filteredProducts.length} {filteredProducts.length===1?'item':'itens'}</span>}</div><label className="waiter-search product-search"><span>Buscar produto</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Pizza, bebida, sabor…" /></label><div className="waiter-product-list">{!filteredProducts.length&&<p className="waiter-muted" role="status">Nenhum produto encontrado. Tente outro sabor.</p>}{filteredProducts.map((item) => <button type="button" onClick={() => setProduct(item)} key={item.id}><span><strong>{item.name}</strong><small>{item.category || 'Cardápio'} · {item.description || 'Sem descrição'}</small></span><b>{money(item.price_cents)}</b></button>)}</div></section>
        </>}
      </section>

      <aside ref={editCart} className="waiter-cart" data-empty={!selectedTable&&!items.length} aria-label="Pedido em edição"><div className="waiter-cart-head"><div><span>EM EDIÇÃO</span><h2>{selectedTable?`Mesa ${selectedTable}`:'Pedido'}</h2></div><small>{items.length} {items.length===1?'item':'itens'}</small></div>{selectedTable&&<button className="waiter-return house-link" onClick={()=>menuStart.current?.scrollIntoView({block:'start'})}>Voltar aos produtos</button>}{items.length ? <div className="waiter-cart-items">{items.map((item) => <article key={item.key}><div><strong>{item.flavorNames.join(' / ')}</strong><small>{item.quantity}× {item.sizeName}{item.isDrink?(item.serviceTiming==='NOW'?' · Levar agora':' · Junto com a pizza'):''}{item.crustName ? ` · Borda ${item.crustName}` : ''}{item.notes ? ` · ${item.notes}` : ''}</small></div><div><b>{money(item.estimateCents)}</b><button aria-label={'Remover '+item.flavorNames.join(' / ')} type="button" onClick={() => removeItem(item.key)}>Remover</button></div></article>)}</div> : <p className="waiter-cart-empty">Os itens escolhidos para a mesa aparecerão aqui.</p>}<footer className="waiter-cart-footer"><div><span>Total estimado</span><strong>{money(total)}</strong></div><button type="button" onClick={sendOrder} disabled={!selectedTable || !items.length || sending || !online}>{sending ? 'Enviando…' : online ? 'Enviar para produção' : 'Aguardando conexão'}</button><small>{online ? 'O pedido só é enviado após esta confirmação.' : 'Rascunho salvo somente neste dispositivo.'}</small></footer></aside>
    </div>
    {product && <Dialog className="menu-dialog" label={'Personalizar '+product.name} onClose={()=>setProduct(null)}>
      <PizzaConfigurator product={product} menu={menu} mode="waiter" onAdd={addItem} onClose={()=>setProduct(null)}/>
    </Dialog>}
  </main>;
}
