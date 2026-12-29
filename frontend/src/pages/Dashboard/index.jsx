import {useCallback, useEffect, useRef, useState} from 'react';
import {Link} from 'react-router-dom';
import api from '../../services/api';
import './Dashboard.css';

const formatarReais = centavos => (Number(centavos)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const mins = segundos => segundos==null ? 'Sem dados' : segundos<60 ? segundos+' s' : Math.floor(segundos/60)+' min';
const dataCalendario = valor => valor?.split('-').reverse().join('/');
const PERIODS=[['today','Hoje'],['yesterday','Ontem'],['week','Esta semana'],['month','Este mês'],['custom','Personalizado']];
const caixas=[['LOWER','Salão de baixo'],['UPPER','Salão de cima'],['FRONT','Frente']];
const channels={COUNTER:'Balcão',PHONE:'Telefone',PICKUP:'Retirada',DELIVERY:'Entrega',TABLE:'Salão'};
const etapas={CONFIRMED:'Confirmado',PRODUCTION:'Em preparo',EXPEDITION:'Em conferência',RELEASED:'Liberado',DELIVERED:'Entregue'};

function Row({label: rotulo,children: filhos,alert}){
  return <div className="ledger-line"><dt>{rotulo}</dt><dd className={alert?'attention':''}>{filhos}</dd></div>;
}

function Sales({data: dados}){
  const days=dados.dailySales.slice(-10);
  const top=dados.topProducts.slice(0,5);
  const max=Math.max(1,...days.map(dia=>dia.revenueCents));
  const change=dados.revenueChangePercent;
  const {from: origem,to: destino}=dados.period;
  return (
    <>
      <div className="ledger-total">
        <span>{dataCalendario(origem)}{origem!==destino&&' a '+dataCalendario(destino)}</span>
        <strong>{formatarReais(dados.revenueCents)}</strong>
      </div>
      <dl>
        <Row label="Pedidos pagos">{dados.orders}</Row>
        <Row label="Ticket médio">{formatarReais(dados.averageTicketCents)}</Row>
        <Row label="Período anterior">{formatarReais(dados.previousRevenueCents)}</Row>
        {change!=null&&<Row label="Variação">{change>0?'+':''}{change.toLocaleString('pt-BR')}%</Row>}
      </dl>
      {!days.length&&<p>Nenhuma venda paga nesse período.</p>}
      {days.length>0&&<><h3>Vendas por dia</h3>
        {dados.dailySales.length>10&&<p>Últimos 10 dias com vendas.</p>}
        <dl>{days.map(dia=><div className="ledger-line daily" key={dia.day}>
          <dt><time dateTime={dia.day}>{dataCalendario(dia.day).slice(0,5)}</time></dt>
          <dd><svg aria-hidden="true" viewBox="0 0 100 8" preserveAspectRatio="none"><rect width={100*dia.revenueCents/max} height="8" fill="currentColor"/></svg>{formatarReais(dia.revenueCents)}</dd>
        </div>)}</dl>
      </>}
      {top.length>0&&<><h3>Itens mais pedidos</h3>
        <dl>{top.map(item=><Row key={item.id} label={item.name}>{item.selections}</Row>)}</dl>
        <p>Uma pizza meio a meio conta uma vez para cada sabor.</p>
      </>}
    </>
  );
}

function Live({data: dados}){
  const aberto=dados.cash.registers;
  return (
    <section className="ledger-now" aria-labelledby="live-title">
      <div className="ledger-head"><h2 id="live-title">Operação agora</h2><Link to="/gerencia">Gerenciar</Link></div>
      <h3>Caixas abertos <span>{aberto.length} de {caixas.length}</span></h3>
      <dl>{caixas.map(([codigo,nome])=>{
        const ativo=aberto.some(r=>r.register_code===codigo);
        return <Row key={codigo} label={nome}>{ativo?<span className="opened">Aberto</span>:'Fechado'}</Row>;
      })}</dl>
      <h3>Preparo e entrega</h3>
      <dl>
        <Row label="Tarefas em produção">{dados.queues.tasks}</Row>
        <Row label="Aguardando liberação">{dados.queues.blocked}</Row>
        <Row label="Em conferência">{dados.expedition}</Row>
        <Row label="Aguardando retirada">{dados.pickupsReady}</Row>
        <Row label="Aguardando motoboy">{dados.deliveries.waiting}</Row>
        <Row label="Entregas atribuídas">{dados.deliveries.assigned}</Row>
        <Row label="Em rota">{dados.deliveries.inRoute}</Row>
      </dl>
      <h3>Tempo médio de hoje</h3>
      <dl>
        <Row label="Cozinha">{mins(dados.stationTimes?.KITCHEN?.averageSeconds)}</Row>
        <Row label="Pizzaiolos">{mins(dados.stationTimes?.PIZZAIOLO?.averageSeconds)}</Row>
      </dl>
      <h3>Controle</h3>
      <dl>
        <Row label="Documentos fiscais pendentes">{dados.fiscal.pending}</Row>
        <Row label="Documentos fiscais rejeitados" alert={dados.fiscal.rejected>0}>{dados.fiscal.rejected}</Row>
        <Row label="Dispositivos conectados">{dados.devices.filter(d=>d.active).length}</Row>
      </dl>
    </section>
  );
}

function Queue({orders: pedidos}){
  return (
    <section aria-label="Fila atual">
      <h2>Pedidos em aberto</h2>
      {!pedidos.length?<p>Nenhum pedido em aberto.</p>:<table>
        <caption>Os mais antigos aparecem primeiro.</caption>
        <thead><tr><th>Pedido</th><th>Etapa</th><th>Espera</th></tr></thead>
        <tbody>{pedidos.map(o=><tr key={o.id}>
          <th scope="row">#{o.id} <span>{o.table_number?'Mesa '+o.table_number:channels[o.channel]||o.channel}</span></th>
          <td>{etapas[o.status]||o.status}</td><td>{o.age_minutes>=60?Math.floor(o.age_minutes/60)+' h '+o.age_minutes%60+' min':o.age_minutes+' min'}</td>
        </tr>)}</tbody>
      </table>}
    </section>
  );
}

function Production({data}){
  if(!data)return null;
  return <section aria-labelledby="production-title">
    <h2 id="production-title">Produção no período selecionado</h2>
    {!data.stations.length?<p>Sem tarefas com horários completos no período.</p>:data.stations.map(s=><div key={s.station}>
      <h3>{s.station==='KITCHEN'?'Cozinha':s.station==='PIZZAIOLO'?'Pizzaiolos':s.station}</h3>
      <dl><Row label="Espera média">{mins(s.waitSeconds)}</Row>
        <Row label="Preparo médio">{mins(s.prepSeconds)}</Row>
        <Row label="Tarefas medidas">{s.samples}</Row></dl>
    </div>)}
    <dl><Row label="Pedido até entrega">{mins(data.totalSeconds)}</Row>
      <Row label="Liberação até entrega">{mins(data.deliverySeconds)}</Row>
      <Row label="Pedidos entregues medidos">{data.orderSamples}</Row></dl>
  </section>;
}

function PainelDeIndicadores() {
  const [dados,setData]=useState(null),[erro,definirErro]=useState(''),[refreshing,setRefreshing]=useState(false);
  const [period,setPeriod]=useState('today'),[origem,setFrom]=useState(''),[destino,setTo]=useState('');
  const latest=useRef(0);
  const invalid=period==='custom'&&(!origem||!destino||origem>destino);
  const lastPeriod=useRef('period=today');
  const carregar=useCallback(async()=>{
    const solicitar=++latest.current;
    const consulta=invalid ? lastPeriod.current : new URLSearchParams(
      period==='custom' ? {period,from: origem,to: destino} : {period}
    ).toString();
    setRefreshing(true);
    try {
      const {data:resultado}=await api.get('/staff/dashboard?'+consulta);
      if(solicitar!==latest.current)return;
      lastPeriod.current=consulta;
      setData(resultado);
      definirErro('');
    } catch(e) {
      if(solicitar===latest.current)definirErro(e.message);
    } finally {
      if(solicitar===latest.current)setRefreshing(false);
    }
  },[invalid,period,origem,destino]);

  useEffect(()=>{
    if(!invalid)carregar();
    else setRefreshing(false);
    const id=setInterval(carregar,20000);
    return ()=>{latest.current++;clearInterval(id)};
  },[carregar,invalid]);

  return (
    <main className="ks-dashboard-page ledger">
      <div className="ledger-tools">
        <span>{refreshing?'Atualizando…':erro?'Atualização interrompida':invalid?'Aguardando datas':'Atualização automática a cada 20 segundos'}</span>
        <button onClick={()=>carregar()} disabled={refreshing||invalid}>Atualizar</button>
      </div>
      {erro&&<div className="manager-alert" role="alert">Falha ao atualizar o painel. {erro} {dados&&'Exibindo a última consulta.'}</div>}
      <div className="ledger-grid">
        <div>
          <section aria-labelledby="sales-title">
            <div className="ledger-head">
              <h2 id="sales-title">Vendas pagas</h2>
              <select aria-label="Filtrar período" value={period} onChange={e=>setPeriod(e.target.value)}>{PERIODS.map(([chave,rotulo])=><option key={chave} value={chave}>{rotulo}</option>)}</select>
            </div>
            {period==='custom'&&<div className="ledger-dates">
              <label>Início <input type="date" value={origem} onChange={e=>setFrom(e.target.value)}/></label>
              <label>Fim <input type="date" value={destino} min={origem||undefined} onChange={e=>setTo(e.target.value)}/></label>
            </div>}
            {invalid&&<p role="status">Escolha o início e o fim do período. Os valores exibidos são da última consulta.</p>}
            {dados?<Sales data={dados}/>:!erro&&<p role="status">Carregando vendas…</p>}
          </section>
          {dados&&<Production data={dados.production}/>}
          {dados&&<Queue orders={dados.oldestOrders}/>}
        </div>
        {dados&&<Live data={dados}/>}
      </div>
    </main>
  );
}

export { PainelDeIndicadores as default };
