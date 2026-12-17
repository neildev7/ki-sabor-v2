import AcessoAMesa from '../../components/TableAccess.jsx';
import {belongs as pertenceAoPosto} from '../../lib/desk';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import ConfiguradorDePizza, { money as formatarReais } from '../../components/PizzaConfigurator';
import {terms as termos,productMatch as produtoCorresponde} from '../../lib/menuSearch';
import { loadWaiterDraft as carregarRascunhoDoGarcom, saveWaiterDraft as salvarRascunhoDoGarcom } from '../../lib/offlineDraft';
import PainelDeEntregas,{ServiceItemList as ListaDeItensParaServir,Arrivals,useDrinkLabels as usarRotulosDeBebidas} from '../../components/DeliveryBoard';
import {Brand as Marca,Dialog as CaixaDeDialogo} from '../../components/House';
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
function TableStatus({ table: mesa, newQr }) {
  const pedidos = Number(mesa.active_orders || 0);
  if (newQr) return <span className="waiter-table-state new-qr">Novo QR</span>;
  if (!pedidos) return <span className="waiter-table-state free">Livre</span>;
  return <span className="waiter-table-state busy">{pedidos} <span className="waiter-count-text">pedido{pedidos === 1 ? '' : 's'}</span><span className="waiter-count-short" aria-hidden="true">ped.</span></span>;
}

export default function Garcom({ user: usuario }) {
  const navegar = useNavigate();
  const requestKey = useRef(null);
  const knownQrOrderCounts = useRef(new Map());
  const [salao,setFloor]=useState(()=>sessionStorage.getItem('ks_waiter_floor')||'');
  function chooseFloor(valor){
    if(!pertenceAoPosto(valor,selectedTable)&&selectedTable){
      if(itens.length)return definirErro('Envie o pedido em edição ou remova os itens antes de trocar de salão.');
      detailRequest.current++;setLoadingTable(false);setSelectedTable(null);setDetail(null);
    }
    sessionStorage.setItem('ks_waiter_floor',valor);
    setFloor(valor);setTableSearch('');
  }
  const [mesas, setTables] = useState([]);
  const [chamadas, definirChamadas] = useState([]);
  const [entregas, definirEntregas] = useState([]);
  const [menu, definirCardapio] = useState({ products: [], sizes: [], overrides: [], crusts: [] });
  const [selectedTable, setSelectedTable] = useState(null);
  const [detalhe, setDetail] = useState(null);
  const [itens, definirItens] = useState([]);
  const [produto, setProduct] = useState(null);
  const [busca, definirBusca] = useState('');
  const [tableSearch, setTableSearch] = useState('');
  const [carregando, definirCarregamento] = useState(true);
  const [loadingTable, setLoadingTable] = useState(false);
  const [sending, setSending] = useState(false);
  const [online, setOnline] = useState(() => typeof navigator !== 'undefined' && navigator.onLine);
  const [draftReady, setDraftReady] = useState(false);
  const [intentKey, setIntentKey] = useState(null);
  const [erro, definirErro] = useState('');
  const [aviso, definirAviso] = useState('');
  const [deliveryBusy, setDeliveryBusy] = useState(null);
  const [newQrOrders, setNewQrOrders] = useState([]);

  const bebidas=usarRotulosDeBebidas(menu.products);
  const detailRequest=useRef(0);
  const tableHeading=useRef(null);
  function openTable(numero){
    if(itens.length && numero!==selectedTable){
      definirErro('O pedido da mesa '+selectedTable+' está em edição. Envie ou remova os itens antes de trocar de mesa.');
      return false;
    }
    setNewQrOrders(anterior=>anterior.filter(n=>n!==numero));
    if(numero===selectedTable)refreshTable(numero);
    else {setDetail(null);setSelectedTable(numero)}
    if(window.matchMedia('(max-width:930px)').matches){
      requestAnimationFrame(()=>tableHeading.current?.scrollIntoView({block:'start'}));
    }
    return true;
  }
  const atualizar = useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) definirCarregamento(true);
    try {
      const [tableResult, callResult, menuResult, deliveryResult] = await Promise.all([
        api.get('/staff/pdv/tables'),
        api.get('/staff/pdv/calls'),
        api.get('/public/menu'),
        api.get('/staff/pdv/deliveries'),
      ]);
      const tableRows=tableResult.data.tables||[];
      const previous=knownQrOrderCounts.current;
      const arrived=tableRows.filter((mesa)=>previous.size&&Number(mesa.qr_orders)>Number(previous.get(Number(mesa.number))||0)).map((mesa)=>Number(mesa.number));
      if(arrived.length){setNewQrOrders((anterior)=>Array.from(new Set([...anterior,...arrived])));}
      knownQrOrderCounts.current=new Map(tableRows.map((mesa)=>[Number(mesa.number),Number(mesa.qr_orders)||0]));
      setTables(tableRows);
      definirChamadas(callResult.data.calls || []);
      definirCardapio(menuResult.data || { products: [], sizes: [], overrides: [], crusts: [] });
      definirEntregas(deliveryResult.data.items || []);
      definirErro('');
    } catch (motivo) {
      definirErro(motivo.message || 'Não foi possível atualizar a estação.');
    } finally { definirCarregamento(false); }
  }, []);

  const refreshTable = useCallback(async (numeroMesa,quiet=false) => {
    if (!numeroMesa) return;
    const solicitar=++detailRequest.current;
    if(!quiet)setLoadingTable(true);
    try {
      const { data: dados } = await api.get(`/staff/pdv/table/${numeroMesa}`);
      if(solicitar!==detailRequest.current)return;
      setDetail(dados);
      if(!quiet)definirErro('');
    } catch (motivo) {
      if(solicitar!==detailRequest.current)return;
      if(!quiet)setDetail(null);
      definirErro(motivo.message || 'Não foi possível abrir a comanda.');
    } finally { if(solicitar===detailRequest.current)setLoadingTable(false); }
  }, []);

  useEffect(() => {
    atualizar();
    const refreshTimer = setInterval(() => atualizar({ quiet: true }), 15000);
    const onlineHandler = () => { setOnline(true); definirAviso('Conexão restaurada. Revise e envie os itens salvos.'); atualizar({ quiet: true }); };
    const offlineHandler = () => { setOnline(false); definirAviso('Sem conexão. O rascunho continua salvo neste dispositivo, mas ainda não chegou à cozinha.'); };
    window.addEventListener('online', onlineHandler);
    window.addEventListener('offline', offlineHandler);
    return () => { clearInterval(refreshTimer); window.removeEventListener('online', onlineHandler); window.removeEventListener('offline', offlineHandler); };
  }, [atualizar]);

  useEffect(() => {
    let ativo = true;
    carregarRascunhoDoGarcom(usuario.id).then((rascunho) => {
      if (!ativo) return;
      if(rascunho.tableNumber&&!pertenceAoPosto(sessionStorage.getItem('ks_waiter_floor'),rascunho.tableNumber)){
        sessionStorage.removeItem('ks_waiter_floor');setFloor('');
      }
      setSelectedTable(rascunho.tableNumber || null);
      definirItens(rascunho.items || []);
      setIntentKey(rascunho.intentKey || null);
      requestKey.current = rascunho.intentKey || null;
      setDraftReady(true);
      if (rascunho.items?.length) definirAviso('Rascunho recuperado deste dispositivo. Revise-o antes de enviar.');
    });
    return () => { ativo = false; };
  }, []);

  useEffect(()=>{
    if(!selectedTable){setDetail(null);return}
    refreshTable(selectedTable);
    const temporizador=setInterval(()=>refreshTable(selectedTable,true),15000);
    return ()=>{clearInterval(temporizador);detailRequest.current++};
  },[selectedTable,refreshTable]);
  useEffect(() => {
    if (!draftReady) return;
    salvarRascunhoDoGarcom({ tableNumber: selectedTable, items: itens, intentKey },usuario.id).catch(() => {
      definirAviso('Não foi possível atualizar o rascunho local. Mantenha esta tela aberta até confirmar o pedido.');
    });
  }, [draftReady, intentKey, itens, selectedTable]);

  const floorDeliveries=entregas.filter(d=>pertenceAoPosto(salao,d.tableNumber));
  const filteredTables = useMemo(() => mesas.filter((mesa) => pertenceAoPosto(salao,mesa.number)&&String(mesa.number).includes(tableSearch.trim())), [mesas, tableSearch,salao]);
  const filteredProducts = useMemo(()=>{
    const consulta=termos(busca);
    return menu.products.filter(produto=>produtoCorresponde(produto,consulta));
  },[menu.products,busca]);
  const editCart=useRef(null);
  const menuStart=useRef(null);
  const total = useMemo(() => itens.reduce((soma, item) => soma + Number(item.estimateCents || 0), 0), [itens]);

  function addItem(item) {
    definirItens((anterior) => [...anterior, item]);
    setProduct(null);
    requestKey.current = null;
    definirAviso(`${item.flavorNames.join(' / ')} no rascunho. Revise antes de enviar.`);
  }
  function removeItem(chave) { definirAviso('Item removido do rascunho.'); definirItens((anterior) => anterior.filter((item) => item.key !== chave)); requestKey.current = null; }
  async function resolveCall(id) {
    try {
      await api.post(`/staff/pdv/calls/${id}/resolve`);
      definirChamadas((atual) => atual.filter((chamada) => Number(chamada.id) !== Number(id)));
      definirAviso('Chamado marcado como atendido.');
    } catch (motivo) { definirErro(motivo.message || 'Não foi possível concluir o chamado.'); }
  }
  async function deliverOrder(id) {
    setSending(true);
    try {
      await api.post(`/staff/pdv/order/${id}/deliver`);
      definirAviso(`Pedido #${id} confirmado como entregue.`);
      await Promise.all([atualizar({ quiet: true }), refreshTable(selectedTable)]);
    } catch (motivo) { definirErro(motivo.message || 'Não foi possível confirmar a entrega.'); }
    finally { setSending(false); }
  }
  async function deliverItem(id) {
    setDeliveryBusy(id);
    definirErro('');
    try {
      await api.post(`/staff/pdv/delivery-item/${id}/deliver`, {});
      definirAviso('Item confirmado como entregue à mesa.');
      await Promise.all([atualizar({ quiet: true }), selectedTable ? refreshTable(selectedTable) : Promise.resolve()]);
    } catch (motivo) { definirErro(motivo.message || 'Não foi possível confirmar a entrega do item.'); }
    finally { setDeliveryBusy(null); }
  }
  async function sendOrder() {
    if (!selectedTable || !itens.length || sending) return;
    if (!online) { definirAviso('O pedido permanece salvo somente neste dispositivo. Conecte-se para enviá-lo à cozinha.'); return; }
    setSending(true); definirErro('');
    const chave = intentKey || crypto.randomUUID();
    if (!intentKey) setIntentKey(chave);
    requestKey.current = chave;
    try {
      const { data: dados } = await api.post('/staff/pdv/assisted', {
        tableNumber: selectedTable,
        items: itens.map((item) => ({ flavorIds: item.flavorIds, sliceCounts: item.sliceCounts, sizeCode: item.sizeCode, quantity: item.quantity, crustId: item.crustId, notes: item.notes, serviceTiming:item.serviceTiming })),
      }, { headers: { 'Idempotency-Key': chave } });
      definirItens([]); setIntentKey(null); requestKey.current = null;
      definirAviso(`Pedido #${dados.orderId} confirmado. A produção foi notificada.`);
      await Promise.all([atualizar({ quiet: true }), refreshTable(selectedTable)]);
    } catch (motivo) { definirErro(motivo.message || 'O pedido não foi enviado. Revise a conexão e tente novamente.'); }
    finally { setSending(false); }
  }
  async function exit() {
    try{await api.post('/auth/logout',{})}catch(e){if(e.status!==401){window.alert('Não foi possível encerrar a sessão. Confira a conexão e tente sair novamente.');return;}}
    await salvarRascunhoDoGarcom({items:[]},usuario.id).catch(()=>{});
    api.clearCsrf();
    navegar('/login', { replace: true });
  }

  return (
    <main className="waiter-app">
      <a className="skip-link" href="#waiter-main">Ir para o atendimento</a>
      <header className="waiter-header">
        <Marca/><strong className="waiter-station">Garçom</strong>
        <div className="waiter-header-right"><span className={`waiter-connection ${online ? 'online' : 'offline'}`}><i/>{online ? 'Conectado' : 'Sem conexão'}</span><span className="waiter-user">{usuario?.name || 'Garçom'}</span><button type="button" className="worker-logout" onClick={exit}>Sair</button></div>
      </header>
      {(erro || aviso) && <div className="waiter-messages">{erro && <div className="waiter-message error" role="alert">{erro}<button type="button" onClick={() => definirErro('')} aria-label="Fechar erro">×</button></div>}{aviso && <div className="waiter-message notice" role="status">{aviso}<button type="button" onClick={() => definirAviso('')} aria-label="Fechar aviso">×</button></div>}</div>}
      <Arrivals label="Novo pedido pelo QR" tables={newQrOrders.filter(n=>pertenceAoPosto(salao,n))} onOpen={openTable}/>
      <div className="waiter-layout" id="waiter-main">
        <aside className="waiter-tables-panel" aria-label="Mesas">
          <div className="waiter-panel-title"><div><h1>Mesas</h1></div><button type="button" title="Atualizar mesas" onClick={() => atualizar()} disabled={carregando}>Atualizar</button></div>
          <div className="ks-floor-tabs" role="group" aria-label="Filtrar por salão">{[['','Todos'],['LOWER','De baixo'],['UPPER','De cima']].map(([valor,nome])=><button type="button" key={valor} aria-pressed={salao===valor} onClick={()=>chooseFloor(valor)}>{nome}</button>)}</div>
          <label className="waiter-search"><span>Buscar mesa</span><input type="search" inputMode="numeric" value={tableSearch} onChange={(evento) => setTableSearch(evento.target.value.replace(/\D/g, ''))} placeholder="Número da mesa" /></label>
          <div className="waiter-call-list" aria-label="Chamados abertos">{chamadas.filter(c=>pertenceAoPosto(salao,c.table_number)).map((chamada) => <button className="waiter-call" type="button" key={chamada.id} onClick={() => { if(openTable(Number(chamada.table_number)))resolveCall(chamada.id); }}><span>Mesa {chamada.table_number}</span><small>{chamada.reason || 'Atendimento'}</small></button>)}</div>
          {floorDeliveries.length>0&&<a href="#servico-mesas" className="waiter-service-link">Ver itens para levar às mesas</a>}
          <div className="waiter-table-grid" key={salao}>{carregando ? <p className="waiter-loading">Carregando mesas…</p> : !filteredTables.length?<p className="waiter-muted" role="status">Nenhuma mesa encontrada.</p>:filteredTables.map((mesa) => <button type="button" key={mesa.number} aria-pressed={selectedTable===Number(mesa.number)} onClick={() => openTable(Number(mesa.number))} className={`waiter-table ${selectedTable === Number(mesa.number) ? 'selected' : ''} ${Number(mesa.active_orders) ? 'occupied' : ''} ${newQrOrders.includes(Number(mesa.number))?'new-qr':''}`}><strong>{mesa.number}</strong><TableStatus table={mesa} newQr={newQrOrders.includes(Number(mesa.number))}/></button>)}</div>
        </aside>

        <section id="servico-mesas" tabIndex={-1} className="waiter-workspace" aria-live="polite">
          <PainelDeEntregas deliveries={floorDeliveries} busyId={deliveryBusy} onDeliver={deliverItem} drinks={bebidas} onOpenTable={openTable} title="Itens para levar às mesas" emptyLabel="Nenhum item aguardando entrega no salão."/>
          {!selectedTable ? <div className="waiter-empty"><h2>Selecione uma mesa</h2><p>Toque no número para abrir a comanda.</p></div> : <>
            <div ref={tableHeading} className="waiter-table-heading"><div><span>MESA {selectedTable}</span><h2>{loadingTable ? 'Carregando comanda…' : detalhe?.orders?.length ? 'Comanda em andamento' : 'Pronta para atendimento'}</h2></div><button type="button" onClick={() => refreshTable(selectedTable)} disabled={loadingTable}>Atualizar comanda</button></div>
            <AcessoAMesa key={selectedTable} number={selectedTable}/>
            {detalhe && <section className="waiter-order-history"><div className="waiter-section-head"><h3>Pedidos desta mesa</h3><small>{detalhe.groupTables?.length > 1 ? `Comanda unida: ${detalhe.groupTables.map((mesa) => mesa.number).join(', ')}` : 'Comanda individual'}</small></div>{detalhe.orders?.length ? detalhe.orders.map((pedido) => <article key={pedido.id} className="waiter-order-row"><div><strong>Pedido #{pedido.id}</strong><span className={`waiter-order-status status-${String(pedido.status).toLowerCase()}`}>{STATUS[pedido.status] || pedido.status}</span><small className="waiter-order-origin">{pedido.channel==='TABLE'?'Pedido pelo QR do cliente':'Lançado pela equipe'}</small>{pedido.customer_name&&<small className="waiter-order-origin">{pedido.customer_name} · <a href={'tel:'+pedido.customer_phone}>{pedido.customer_phone}</a></small>}</div><div><b>{formatarReais(pedido.total_cents)}</b>{pedido.status === 'RELEASED' && <button type="button" onClick={() => deliverOrder(pedido.id)} disabled={sending}>Entregar pedido inteiro</button>}</div><ListaDeItensParaServir drinks={bebidas} items={pedido.items}/></article>) : <p className="waiter-muted">Nenhum pedido ativo. Adicione os itens abaixo para iniciar a comanda.</p>}</section>}
            <section ref={menuStart} className="waiter-menu"><div className="waiter-section-head"><div><h3>Adicionar ao pedido</h3><small>Escolha um produto para personalizar.</small></div>{itens.length?<button type="button" className="waiter-jump" onClick={()=>editCart.current?.scrollIntoView({block:'start'})}>Revisar · {formatarReais(total)}</button>:<span>{filteredProducts.length} {filteredProducts.length===1?'item':'itens'}</span>}</div><label className="waiter-search product-search"><span>Buscar produto</span><input type="search" value={busca} onChange={(evento) => definirBusca(evento.target.value)} placeholder="Pizza, bebida, sabor…" /></label><div className="waiter-product-list">{!filteredProducts.length&&<p className="waiter-muted" role="status">Nenhum produto encontrado. Tente outro sabor.</p>}{filteredProducts.map((item) => <button type="button" onClick={() => setProduct(item)} key={item.id}><span><strong>{item.name}</strong><small>{item.category || 'Cardápio'} · {item.description || 'Sem descrição'}</small></span><b>{formatarReais(item.price_cents)}</b></button>)}</div></section>
          </>}
        </section>

        <aside ref={editCart} className="waiter-cart" data-empty={!selectedTable&&!itens.length} aria-label="Pedido em edição"><div className="waiter-cart-head"><div><span>EM EDIÇÃO</span><h2>{selectedTable?`Mesa ${selectedTable}`:'Pedido'}</h2></div><small>{itens.length} {itens.length===1?'item':'itens'}</small></div>{selectedTable&&<button className="waiter-return house-link" onClick={()=>menuStart.current?.scrollIntoView({block:'start'})}>Voltar aos produtos</button>}{itens.length ? <div className="waiter-cart-items">{itens.map((item) => <article key={item.key}><div><strong>{item.flavorNames.join(' / ')}</strong><small>{item.quantity}× {item.sizeName}{item.isDrink?(item.serviceTiming==='NOW'?' · Levar agora':' · Junto com a pizza'):''}{item.crustName ? ` · Borda ${item.crustName}` : ''}{item.notes ? ` · ${item.notes}` : ''}</small></div><div><b>{formatarReais(item.estimateCents)}</b><button aria-label={'Remover '+item.flavorNames.join(' / ')} type="button" onClick={() => removeItem(item.key)}>Remover</button></div></article>)}</div> : <p className="waiter-cart-empty">Os itens escolhidos para a mesa aparecerão aqui.</p>}<footer className="waiter-cart-footer"><div><span>Total estimado</span><strong>{formatarReais(total)}</strong></div><button type="button" onClick={sendOrder} disabled={!selectedTable || !itens.length || sending || !online}>{sending ? 'Enviando…' : online ? 'Enviar para produção' : 'Aguardando conexão'}</button><small>{online ? 'O pedido só é enviado após esta confirmação.' : 'Rascunho salvo somente neste dispositivo.'}</small></footer></aside>
      </div>
      {produto && <CaixaDeDialogo className="menu-dialog" label={'Personalizar '+produto.name} onClose={()=>setProduct(null)}>
        <ConfiguradorDePizza product={produto} menu={menu} mode="waiter" onAdd={addItem} onClose={()=>setProduct(null)}/>
      </CaixaDeDialogo>}
    </main>
  );
}
