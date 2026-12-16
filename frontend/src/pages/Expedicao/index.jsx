import {pizzaSizeName} from '../../lib/pizzaSizes.js';
import {useDrinkLabels} from '../../lib/useDrinkLabels';
import {Brand} from '../../components/House';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import './Expedicao.css';
import '../../components/WorkerLogout.css';

import {minutesSince,waitLabel} from '../../lib/serviceTime';

function groupOrders(items) {
  const byOrder = new Map();
  for (const item of items || []) {
    const orderId = Number(item.order_id ?? item.id);
    if (!byOrder.has(orderId)) {
      byOrder.set(orderId, {
        id: orderId,
        tableNumber: item.table_number ? Number(item.table_number) : null,
        channel: item.channel || '',
        createdAt: item.created_at,
        items: [],
      });
    }
    byOrder.get(orderId).items.push(item);
  }
  return [...byOrder.values()].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
}

function orderLabel(order) {
  return order.tableNumber ? `Mesa ${order.tableNumber}` : `Pedido #${order.id}`;
}

export default function Expedicao({ user,desk,onCount,onChange }) {
  const drinks=useDrinkLabels();
  const navigate = useNavigate();
  const [payload, setPayload] = useState({ items: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyItem, setBusyItem] = useState(null);
  const [busyOrder, setBusyOrder] = useState(null);
  const [now, setNow] = useState(() => new Date());

  const options=useMemo(()=>desk?{headers:{'X-KS-Register':desk}}:{},[desk]);
  const load = useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) setLoading(true);
    try {
      const { data } = await api.get('/staff/expedition/orders',options);
      setPayload(data || { items: [] });
      setError('');
    } catch (reason) {
      setError(reason.message || 'Não foi possível carregar a fila de conferência.');
    } finally {
      setLoading(false);
    }
  }, [options]);

  useEffect(() => {
    load();
    const poll = setInterval(() => load({ quiet: true }), 5000);
    const clock = setInterval(() => setNow(new Date()), 15000);
    return () => { clearInterval(poll); clearInterval(clock); };
  }, [load]);

  const orders = useMemo(() => groupOrders(payload.items), [payload.items]);
  useEffect(()=>{onCount?.(orders.length)},[orders.length,onCount]);
  const unchecked = useMemo(() => orders.reduce((count, order) => count + order.items.filter((item) => !Number(item.checked)).length, 0), [orders]);

  async function toggleItem(item) {
    if (busyItem || busyOrder) return;
    setBusyItem(Number(item.item_id));
    setError('');
    try {
      await api.post(`/staff/expedition/item/${item.item_id}/check`, { checked: !Number(item.checked) },options);
      await load({ quiet: true });
    } catch (reason) {
      setError(reason.message || 'Não foi possível atualizar a conferência do item.');
    } finally {
      setBusyItem(null);
    }
  }

  async function release(order) {
    if (busyItem || busyOrder || order.items.some((item) => !Number(item.checked))) return;
    setBusyOrder(order.id);
    setError('');
    try {
      await api.post(`/staff/expedition/order/${order.id}/release`, {},options);
      onChange?.();
      setNotice(`Pedido #${order.id} liberado para entrega.`);
      await load({ quiet: true });
    } catch (reason) {
      setError(reason.message || 'Não foi possível liberar o pedido.');
    } finally {
      setBusyOrder(null);
    }
  }
  async function exit() {
    try{await api.post('/auth/logout',{})}catch(e){if(e.status!==401){window.alert('Não foi possível encerrar a sessão. Confira a conexão e tente sair novamente.');return;}}
    api.clearCsrf();
    navigate('/login', { replace: true });
  }

  return <main className="dispatch-app">
    {!desk&&<header className="dispatch-header">
      <Brand/>
      <div className="dispatch-header-info"><span className="dispatch-live"><i/> Atualização automática</span><span>{user?.name || 'Conferência'}</span><time dateTime={now.toISOString()}>{now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</time><button type="button" className="worker-logout" onClick={exit}>Sair</button></div>
    </header>}

    <section className="dispatch-toolbar" aria-label="Resumo da conferência">
      <div><span>CONFERÊNCIA FINAL</span><h1>Pedidos para conferir</h1><p>{desk==='FRONT'?'Confira os itens antes de liberar para retirada ou entrega.':desk?'Confira os itens prontos e libere o pedido para o garçom.':'Confira os itens antes de liberar o pedido.'}</p></div>
      <div className="dispatch-counts"><span><b>{orders.length}</b> pedido{orders.length === 1 ? '' : 's'} aguardando</span><span><b>{unchecked}</b> {unchecked===1?'item':'itens'} para conferir</span><button type="button" onClick={() => load()} disabled={loading}>Atualizar</button></div>
    </section>

    {(error || notice) && <div className="dispatch-messages">{error && <div role="alert" className="dispatch-message error">{error}<button type="button" onClick={() => setError('')} aria-label="Fechar erro">×</button></div>}{notice && <div role="status" className="dispatch-message notice">{notice}<button type="button" onClick={() => setNotice('')} aria-label="Fechar aviso">×</button></div>}</div>}

    <section className="dispatch-board" aria-live="polite">
      {loading && !orders.length ? <p className="dispatch-empty">Carregando pedidos para conferência…</p> : null}
      {!loading && !orders.length ? <div className="dispatch-empty"><strong>Nenhum pedido aguardando conferência.</strong><span>Pedidos concluídos pelas estações de produção aparecerão aqui.</span></div> : null}
      {orders.map((order) => {
        const allChecked = order.items.every((item) => Number(item.checked));
        const age = minutesSince(order.createdAt, now);
        return <article className={`dispatch-ticket ${allChecked ? 'ready' : ''}`} key={order.id}>
          <header><div><span className="dispatch-overline">{{TABLE:'Mesa · QR',ASSISTED:'Salão',COUNTER:'Balcão',DELIVERY:'Entrega',PICKUP:'Retirada'}[order.channel] || 'Atendimento'}</span><h2>{orderLabel(order)}</h2><small>Pedido #{order.id}</small></div><span className={`dispatch-age ${age >= 25 ? 'late' : age >= 15 ? 'attention' : ''}`}>{waitLabel(age)}</span></header>
          <ul className="dispatch-items">{order.items.map((item) => <li key={item.item_id}><label><input type="checkbox" checked={!!Number(item.checked)} disabled={busyItem !== null || busyOrder !== null} onChange={() => toggleItem(item)} /><span className="dispatch-check" aria-hidden="true"/><span><strong>{item.quantity}× {item.flavors}</strong><small>{drinks.has(item.flavors)?'Bebida':pizzaSizeName(item.size_code)}{item.crust_name ? ` · Borda: ${item.crust_name}` : ''}{item.notes ? ` · ${item.notes}` : ''}</small></span></label>{busyItem === Number(item.item_id) && <em>Salvando…</em>}</li>)}</ul>
          <footer><span>{allChecked ? 'Todos os itens conferidos.' : 'Conferência pendente antes da liberação.'}</span><button type="button" disabled={!allChecked || busyItem !== null || busyOrder !== null} onClick={() => release(order)}>{busyOrder === order.id ? 'Liberando…' : 'Liberar pedido'}</button></footer>
        </article>;
      })}
    </section>
  </main>;
}
