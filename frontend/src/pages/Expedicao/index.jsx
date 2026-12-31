import {pizzaSizeName as nomeDoTamanhoDaPizza} from '../../lib/pizzaSizes.js';
import {Brand as Marca} from '../../components/House';
import SaboresPizza from '../../components/SaboresPizza';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import './Expedicao.css';
import '../../components/WorkerLogout.css';

import {minutesSince,waitLabel} from '../../lib/serviceTime';

function groupOrders(itens) {
  const byOrder = new Map();
  for (const item of itens || []) {
    const pedidoId = Number(item.order_id ?? item.id ?? 0);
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
  const navegar = useNavigate();
  const [dadosPedido, setPayload] = useState({ items: [] });
  const [carregando, definirCarregamento] = useState(true);
  const [erro, definirErro] = useState('');
  const [aviso, definirAviso] = useState('');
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
  async function release(pedido) {
    if (busyOrder) return;
    setBusyOrder(pedido.id);
    definirErro('');
    try {
      await api.post(`/staff/expedition/order/${pedido.id}/release`, {},opcoes);
      aoAlterar?.();
      definirAviso(pedido.tableNumber ? `Pedido da mesa ${pedido.tableNumber} liberado para os garçons.` : `Pedido #${pedido.id} liberado para atendimento.`);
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
        <div className="dispatch-header-info"><span className="dispatch-live"><i/> Atualização automática</span><span>{usuario?.name || 'Expedição'}</span><time dateTime={agora.toISOString()}>{agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</time><button type="button" className="worker-logout" onClick={exit}>Sair</button></div>
      </header>}

      <section className="dispatch-toolbar" aria-label="Fila da expedição">
        <div><span>EXPEDIÇÃO</span><h1>Pizzas prontas</h1><p>{posto==='FRONT'?'Identifique o pedido e libere para retirada ou entrega.':'Anote a mesa e a pizza num papel, coloque o papel junto da pizza e depois libere o pedido para os garçons.'}</p></div>
        <div className="dispatch-counts"><span><b>{pedidos.length}</b> pedido{pedidos.length === 1 ? '' : 's'} aguardando</span><button type="button" onClick={() => carregar()} disabled={carregando}>Atualizar</button></div>
      </section>

      {(erro || aviso) && <div className="dispatch-messages">{erro && <div role="alert" className="dispatch-message error">{erro}<button type="button" onClick={() => definirErro('')} aria-label="Fechar erro">×</button></div>}{aviso && <div role="status" className="dispatch-message notice">{aviso}<button type="button" onClick={() => definirAviso('')} aria-label="Fechar aviso">×</button></div>}</div>}

      <section className="dispatch-board" aria-live="polite">
        {carregando && !pedidos.length ? <p className="dispatch-empty">Carregando pedidos para conferência…</p> : null}
        {!carregando && !pedidos.length ? <div className="dispatch-empty"><strong>Nenhuma pizza aguardando.</strong><span>As pizzas concluídas pelos pizzaiolos aparecerão aqui.</span></div> : null}
        {pedidos.map((pedido) => {
          const age = minutesSince(pedido.createdAt, agora);
          const pizzas=pedido.items.filter(item=>Number(item.is_pizza));
          return (
            <article className="dispatch-ticket ready" key={pedido.id}>
              <header><div><span className="dispatch-overline">{{TABLE:'Mesa · QR',ASSISTED:'Salão',COUNTER:'Balcão',DELIVERY:'Entrega',PICKUP:'Retirada'}[pedido.channel] || 'Atendimento'}</span><h2>{orderLabel(pedido)}</h2><small>Pedido #{pedido.id}</small></div><span className={`dispatch-age ${age >= 25 ? 'late' : age >= 15 ? 'attention' : ''}`}>{waitLabel(age)}</span></header>
              <ul className="dispatch-items">{pizzas.length?pizzas.map((item) => <li key={item.item_id}><span className="dispatch-pizza-mark" aria-hidden="true">P</span><span><strong>{item.quantity}×</strong><SaboresPizza flavors={item.flavors} className="dispatch-sabores"/><small>{nomeDoTamanhoDaPizza(item.size_code)}{item.crust_name ? ` · Borda: ${item.crust_name}` : ''}{item.notes ? ` · ${item.notes}` : ''}</small></span></li>):<li><span><strong>Sem pizza neste pedido</strong><small>Confira o pedido e libere para o atendimento.</small></span></li>}</ul>
              <footer><span>{posto==='FRONT'?'Confirme que o pedido está pronto para sair.':'Anote a identificação no papel e deixe junto da pizza.'}</span><button type="button" disabled={busyOrder !== null} onClick={() => release(pedido)}>{busyOrder === pedido.id ? 'Liberando…' : pedido.tableNumber ? 'Liberar para garçons' : 'Liberar pedido'}</button></footer>
            </article>
          );
        })}
      </section>
    </main>
  );
}
