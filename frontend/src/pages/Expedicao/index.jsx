import {pizzaSizeName as nomeDoTamanhoDaPizza} from '../../lib/pizzaSizes.js';
import {useDrinkLabels as usarRotulosDeBebidas} from '../../lib/useDrinkLabels';
import {Brand as Marca} from '../../components/House';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import './Expedicao.css';
import '../../components/WorkerLogout.css';

import {minutesSince,waitLabel} from '../../lib/serviceTime';

function groupOrders(itens) {
  const byOrder = new Map();
  for (const item of itens || []) {
    const pedidoId = Number(item.order_id ?? item.id);
    if (!byOrder.has(pedidoId)) {
      byOrder.set(pedidoId, {
        id: pedidoId,
        tableNumber: item.table_number ? Number(item.table_number) : null,
        channel: item.channel || '',
        createdAt: item.created_at,
        items: [],
      });
    }
    byOrder.get(pedidoId).items.push(item);
  }
  return [...byOrder.values()].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
}

function orderLabel(pedido) {
  return pedido.tableNumber ? `Mesa ${pedido.tableNumber}` : `Pedido #${pedido.id}`;
}

export default function Expedicao({ user: usuario,desk: posto,onCount,onChange: aoAlterar }) {
  const bebidas=usarRotulosDeBebidas();
  const navegar = useNavigate();
  const [dadosPedido, setPayload] = useState({ items: [] });
  const [carregando, definirCarregamento] = useState(true);
  const [erro, definirErro] = useState('');
  const [aviso, definirAviso] = useState('');
  const [busyItem, setBusyItem] = useState(null);
  const [busyOrder, setBusyOrder] = useState(null);
  const [agora, setNow] = useState(() => new Date());

  const opcoes=useMemo(()=>posto?{headers:{'X-KS-Register':posto}}:{},[posto]);
  const carregar = useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) definirCarregamento(true);
    try {
      const { data: dados } = await api.get('/staff/expedition/orders',opcoes);
      setPayload(dados || { items: [] });
      definirErro('');
    } catch (motivo) {
      definirErro(motivo.message || 'Não foi possível carregar a fila de conferência.');
    } finally {
      definirCarregamento(false);
    }
  }, [opcoes]);

  useEffect(() => {
    carregar();
    const poll = setInterval(() => carregar({ quiet: true }), 5000);
    const clock = setInterval(() => setNow(new Date()), 15000);
    return () => { clearInterval(poll); clearInterval(clock); };
  }, [carregar]);

  const pedidos = useMemo(() => groupOrders(dadosPedido.items), [dadosPedido.items]);
  useEffect(()=>{onCount?.(pedidos.length)},[pedidos.length,onCount]);
  const unchecked = useMemo(() => pedidos.reduce((contagem, pedido) => contagem + pedido.items.filter((item) => !Number(item.checked)).length, 0), [pedidos]);

  async function toggleItem(item) {
    if (busyItem || busyOrder) return;
    setBusyItem(Number(item.item_id));
    definirErro('');
    try {
      await api.post(`/staff/expedition/item/${item.item_id}/check`, { checked: !Number(item.checked) },opcoes);
      await carregar({ quiet: true });
    } catch (motivo) {
      definirErro(motivo.message || 'Não foi possível atualizar a conferência do item.');
    } finally {
      setBusyItem(null);
    }
  }

  async function release(pedido) {
    if (busyItem || busyOrder || pedido.items.some((item) => !Number(item.checked))) return;
    setBusyOrder(pedido.id);
    definirErro('');
    try {
      await api.post(`/staff/expedition/order/${pedido.id}/release`, {},opcoes);
      aoAlterar?.();
      definirAviso(`Pedido #${pedido.id} liberado para entrega.`);
      await carregar({ quiet: true });
    } catch (motivo) {
      definirErro(motivo.message || 'Não foi possível liberar o pedido.');
    } finally {
      setBusyOrder(null);
    }
  }
  async function exit() {
    try{await api.post('/auth/logout',{})}catch(e){if(e.status!==401){window.alert('Não foi possível encerrar a sessão. Confira a conexão e tente sair novamente.');return;}}
    api.clearCsrf();
    navegar('/login', { replace: true });
  }

  return (
    <main className="dispatch-app">
      {!posto&&<header className="dispatch-header">
        <Marca/>
        <div className="dispatch-header-info"><span className="dispatch-live"><i/> Atualização automática</span><span>{usuario?.name || 'Conferência'}</span><time dateTime={agora.toISOString()}>{agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</time><button type="button" className="worker-logout" onClick={exit}>Sair</button></div>
      </header>}

      <section className="dispatch-toolbar" aria-label="Resumo da conferência">
        <div><span>CONFERÊNCIA FINAL</span><h1>Pedidos para conferir</h1><p>{posto==='FRONT'?'Confira os itens antes de liberar para retirada ou entrega.':posto?'Confira os itens prontos e libere o pedido para o garçom.':'Confira os itens antes de liberar o pedido.'}</p></div>
        <div className="dispatch-counts"><span><b>{pedidos.length}</b> pedido{pedidos.length === 1 ? '' : 's'} aguardando</span><span><b>{unchecked}</b> {unchecked===1?'item':'itens'} para conferir</span><button type="button" onClick={() => carregar()} disabled={carregando}>Atualizar</button></div>
      </section>

      {(erro || aviso) && <div className="dispatch-messages">{erro && <div role="alert" className="dispatch-message error">{erro}<button type="button" onClick={() => definirErro('')} aria-label="Fechar erro">×</button></div>}{aviso && <div role="status" className="dispatch-message notice">{aviso}<button type="button" onClick={() => definirAviso('')} aria-label="Fechar aviso">×</button></div>}</div>}

      <section className="dispatch-board" aria-live="polite">
        {carregando && !pedidos.length ? <p className="dispatch-empty">Carregando pedidos para conferência…</p> : null}
        {!carregando && !pedidos.length ? <div className="dispatch-empty"><strong>Nenhum pedido aguardando conferência.</strong><span>Pedidos concluídos pelas estações de produção aparecerão aqui.</span></div> : null}
        {pedidos.map((pedido) => {
          const allChecked = pedido.items.every((item) => Number(item.checked));
          const age = minutesSince(pedido.createdAt, agora);
          return (
            <article className={`dispatch-ticket ${allChecked ? 'ready' : ''}`} key={pedido.id}>
              <header><div><span className="dispatch-overline">{{TABLE:'Mesa · QR',ASSISTED:'Salão',COUNTER:'Balcão',DELIVERY:'Entrega',PICKUP:'Retirada'}[pedido.channel] || 'Atendimento'}</span><h2>{orderLabel(pedido)}</h2><small>Pedido #{pedido.id}</small></div><span className={`dispatch-age ${age >= 25 ? 'late' : age >= 15 ? 'attention' : ''}`}>{waitLabel(age)}</span></header>
              <ul className="dispatch-items">{pedido.items.map((item) => <li key={item.item_id}><label><input type="checkbox" checked={!!Number(item.checked)} disabled={busyItem !== null || busyOrder !== null} onChange={() => toggleItem(item)} /><span className="dispatch-check" aria-hidden="true"/><span><strong>{item.quantity}× {item.flavors}</strong><small>{bebidas.has(item.flavors)?'Bebida':nomeDoTamanhoDaPizza(item.size_code)}{item.crust_name ? ` · Borda: ${item.crust_name}` : ''}{item.notes ? ` · ${item.notes}` : ''}</small></span></label>{busyItem === Number(item.item_id) && <em>Salvando…</em>}</li>)}</ul>
              <footer><span>{allChecked ? 'Todos os itens conferidos.' : 'Conferência pendente antes da liberação.'}</span><button type="button" disabled={!allChecked || busyItem !== null || busyOrder !== null} onClick={() => release(pedido)}>{busyOrder === pedido.id ? 'Liberando…' : 'Liberar pedido'}</button></footer>
            </article>
          );
        })}
      </section>
    </main>
  );
}
