import {pizzaSizeName as nomeDoTamanhoDaPizza} from '../../lib/pizzaSizes.js';
import SaboresPizza from '../../components/SaboresPizza';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import api from '../../services/api';
import './Cozinha.css';

import {minutesSince as minutosDesde,waitLabel} from '../../lib/serviceTime';

function tocarAlerta() {
  try {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    const ctx = new Context();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.value = 0.07;
    osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.18);
    osc.onended = () => ctx.close();
  } catch { /* áudio depende de interação do navegador */ }
}

export default function Cozinha({ user: usuario, initialStation, desk: posto, onCount, onChange: aoAlterar }) {
  const estacao = initialStation || (usuario?.role === 'PIZZAIOLO' ? 'PIZZAIOLO' : 'KITCHEN');
  const [dados, setDados] = useState({ tasks: [], recentDone: [], allDay: [], productionTotals: [] });
  const [horaAtual, setHoraAtual] = useState(new Date());
  const [modoConsolidado, setModoConsolidado] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [updatingId,setUpdatingId]=useState(null);
  const ultimaQtd = useRef(0);

  const carregar = useCallback(async () => {
    try {
      const { data } = await api.get(`/staff/kds/${estacao}`,posto?{headers:{'X-KS-Register':posto}}:{});
      onCount?.(data.tasks.length);
      const novos = data.tasks.filter((t) => t.status === 'READY').length;
      if (novos > ultimaQtd.current) tocarAlerta();
      ultimaQtd.current = novos;
      setDados(data);
      setErro('');
    } catch (e) { setErro(e.message); }
    finally { setCarregando(false); }
  }, [estacao,posto,onCount]);

  useEffect(() => {
    setCarregando(true);
    carregar();
    const temporizador = setInterval(() => { setHoraAtual(new Date()); carregar(); }, 5000);
    return () => clearInterval(temporizador);
  }, [carregar]);

  async function acao(id, tipo) {
    if(updatingId!==null)return;setUpdatingId(id);
    try { await api.post(`/staff/kds/task/${id}/${tipo}`, {},posto?{headers:{'X-KS-Register':posto}}:{}); await carregar();aoAlterar?.(); }
    catch (e) { setErro(e.message); }finally{setUpdatingId(null)}
  }

  const filaNovos = dados.tasks.filter((t) => ['READY', 'WAITING'].includes(t.status));
  const filaPreparo = dados.tasks.filter((t) => t.status === 'IN_PROGRESS');
  const titleByStation = { PIZZAIOLO:['Fila dos pizzaiolos','Montagem e forno'], CASHIER:['Fila de bebidas','Caixa e bebidas'], KITCHEN:['Fila da cozinha','Pré-preparo e cozinha'] };
  const [titulo, subtitulo] = titleByStation[estacao] || titleByStation.KITCHEN;

  const totais = useMemo(() => dados.productionTotals || [], [dados.productionTotals]);

  if (carregando) return <div className="kds-container kds-centralizado">Sincronizando produção...</div>;

  return (
    <div className="kds-container">
      <header className="kds-header">
        <div><h1 className="kds-titulo-principal">{titulo}</h1><span className="kds-subtitulo">{subtitulo}</span></div>
        <div className="kds-controles">
          
          {!posto&&<button aria-pressed={modoConsolidado} className={`btn-visao ${modoConsolidado ? 'modo-consolidado' : ''}`} onClick={() => setModoConsolidado((x) => !x)}>{modoConsolidado ? 'Voltar para pedidos' : 'Visão consolidada'}</button>}
          
        </div>
      </header>

      {erro && <div className="kds-erro" role="alert">{erro}</div>}
      <div className="ks-kds-stat-strip"><div><span>Na fila</span><strong>{filaNovos.length}</strong></div><div><span>Em produção</span><strong>{filaPreparo.length}</strong></div><div><span>Tarefas acima de 25 min</span><strong>{dados.tasks.filter(t => minutosDesde(t.created_at,horaAtual)>=25).length}</strong></div><div><span>Atualiza a cada</span><strong>5 segundos</strong></div></div>

      {modoConsolidado ? (
        <main className="visao-consolidada">
          <h2 className="titulo-consolidado">Produção total ativa</h2>
          <div className="grid-consolidada">
            {totais.length ? totais.map((item) => <div key={`${item.flavors}-${item.size_code}`} className="item-consolidado"><SaboresPizza flavors={item.flavors} className="sabores-consolidado"/>{estacao==='PIZZAIOLO'&&' · '+nomeDoTamanhoDaPizza(item.size_code)}<div className="qtd-consolidada">{item.quantity}</div></div>) : <p className="kds-vazio">Nenhum item na fila.</p>}
          </div>
        </main>
      ) : (
        <main className="kds-board">
          <KdsColuna station={estacao} titulo="Aguardando início" tarefas={filaNovos} agora={horaAtual} tipo="novo" onAction={acao} updatingId={updatingId} />
          <KdsColuna station={estacao} titulo="Em produção" tarefas={filaPreparo} agora={horaAtual} tipo="preparo" onAction={acao} updatingId={updatingId} />
          <section className="kds-coluna kds-recent-column"><div className="kds-coluna-header">Finalizados recentemente <span className="badge-count">{dados.recentDone.length}</span></div><div className="kds-recent-list">{dados.recentDone.length?dados.recentDone.slice(0,10).map(t=><article key={t.id}><strong>{t.table_number?`Mesa ${t.table_number}`:`Pedido #${t.order_id}`}</strong><SaboresPizza flavors={t.flavors} className="sabores-recente"/>{estacao==='PIZZAIOLO'&&' · '+nomeDoTamanhoDaPizza(t.size_code)}<small>Finalizado às {new Date(t.completed_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</small></article>):<p className="kds-vazio">Ainda não há itens finalizados recentemente.</p>}</div></section>
        </main>
      )}
    </div>
  );
}

function KdsColuna({ station: estacao, titulo, tarefas, agora, tipo, onAction, updatingId }) {
  return (
    <section className="kds-coluna">
      <div className={`kds-coluna-header ${tipo === 'novo' ? 'coluna-novos' : 'coluna-preparo'}`}>{titulo}<span className="badge-count">{tarefas.length}</span></div>
      <div className="kds-lista">
        {!tarefas.length && <p className="kds-vazio">Nenhum item nesta fila.</p>}
        {tarefas.map((tarefa) => {
          const min = minutosDesde(tarefa.created_at, agora);
          const sla = min >= 25 ? 'sla-atrasado' : min >= 15 ? 'sla-atencao' : 'sla-ok';
          return (
            <article key={tarefa.id} className={`kds-card ${sla}`}>
              <div className="card-topo"><span className="kds-mesa">{tarefa.table_number ? `Mesa ${tarefa.table_number}` : `Pedido #${tarefa.order_id}`}</span><span className={`kds-tempo ${min >= 25 ? 'atrasado' : ''}`}>{waitLabel(min)}</span></div>
              <div className="kds-item"><span className="kds-tamanho">{tarefa.quantity}×{estacao==='PIZZAIOLO'&&' · '+nomeDoTamanhoDaPizza(tarefa.size_code)}</span><SaboresPizza flavors={tarefa.flavors} className="kds-sabor"/>{estacao==='CASHIER'&&<div className="ks-drink-time">{tarefa.table_number?(tarefa.service_timing==='NOW'?'Levar agora':'Com a pizza'):tarefa.channel==='DELIVERY'?'Entrega':'Retirada no balcão'}</div>}{tarefa.crust_name && <div className="kds-obs">Borda: {tarefa.crust_name}</div>}{tarefa.notes && <div className="kds-obs">{tarefa.notes}</div>}</div>
              {tarefa.status === 'WAITING' ? <div className="kds-dependencia">Aguardando etapa anterior</div> : tarefa.status === 'READY' ? <button className="kds-btn btn-iniciar" disabled={updatingId!==null} onClick={() => onAction(tarefa.id, 'start')}>Começar</button> : <button className="kds-btn btn-finalizar" disabled={updatingId!==null} onClick={() => onAction(tarefa.id, 'complete')}>Concluir</button>}
            </article>
          );
        })}
      </div>
    </section>
  );
}
