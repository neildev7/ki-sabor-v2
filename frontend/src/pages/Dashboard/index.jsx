import {useCallback, useEffect, useRef, useState} from 'react';
import {Link} from 'react-router-dom';
import api from '../../services/api';
import './Dashboard.css';

const money = cents => (Number(cents)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const mins = seconds => seconds==null ? 'Sem dados' : seconds<60 ? seconds+' s' : Math.floor(seconds/60)+' min';
const date = value => value?.split('-').reverse().join('/');
const PERIODS=[['today','Hoje'],['yesterday','Ontem'],['week','Esta semana'],['month','Este mês'],['custom','Personalizado']];
const registers=[['LOWER','Salão de baixo'],['UPPER','Salão de cima'],['FRONT','Frente']];
const channels={COUNTER:'Balcão',PHONE:'Telefone',PICKUP:'Retirada',DELIVERY:'Entrega',TABLE:'Salão'};
const stages={CONFIRMED:'Confirmado',PRODUCTION:'Em preparo',EXPEDITION:'Em conferência',RELEASED:'Liberado',DELIVERED:'Entregue'};

function Row({label,children,alert}){
  return <div className="ledger-line"><dt>{label}</dt><dd className={alert?'attention':''}>{children}</dd></div>;
}

function Sales({data}){
  const days=data.dailySales.slice(-10);
  const top=data.topProducts.slice(0,5);
  const max=Math.max(1,...days.map(day=>day.revenueCents));
  const change=data.revenueChangePercent;
  const {from,to}=data.period;
  return <>
    <div className="ledger-total">
      <span>{date(from)}{from!==to&&' a '+date(to)}</span>
      <strong>{money(data.revenueCents)}</strong>
    </div>
    <dl>
      <Row label="Pedidos pagos">{data.orders}</Row>
      <Row label="Ticket médio">{money(data.averageTicketCents)}</Row>
      <Row label="Período anterior">{money(data.previousRevenueCents)}</Row>
      {change!=null&&<Row label="Variação">{change>0?'+':''}{change.toLocaleString('pt-BR')}%</Row>}
    </dl>
    {!days.length&&<p>Nenhuma venda paga nesse período.</p>}
    {days.length>0&&<><h3>Vendas por dia</h3>
      {data.dailySales.length>10&&<p>Últimos 10 dias com vendas.</p>}
      <dl>{days.map(day=><div className="ledger-line daily" key={day.day}>
        <dt><time dateTime={day.day}>{date(day.day).slice(0,5)}</time></dt>
        <dd><svg aria-hidden="true" viewBox="0 0 100 8" preserveAspectRatio="none"><rect width={100*day.revenueCents/max} height="8" fill="currentColor"/></svg>{money(day.revenueCents)}</dd>
      </div>)}</dl>
    </>}
    {top.length>0&&<><h3>Itens mais pedidos</h3>
      <dl>{top.map(item=><Row key={item.id} label={item.name}>{item.selections}</Row>)}</dl>
      <p>Uma pizza meio a meio conta uma vez para cada sabor.</p>
    </>}
  </>;
}

function Live({data}){
  const open=data.cash.registers;
  return <section className="ledger-now" aria-labelledby="live-title">
    <div className="ledger-head"><h2 id="live-title">Operação agora</h2><Link to="/gerencia">Gerenciar</Link></div>
    <h3>Caixas abertos <span>{open.length} de {registers.length}</span></h3>
    <dl>{registers.map(([code,name])=>{
      const active=open.some(r=>r.register_code===code);
      return <Row key={code} label={name}>{active?<span className="opened">Aberto</span>:'Fechado'}</Row>;
    })}</dl>
    <h3>Preparo e entrega</h3>
    <dl>
      <Row label="Tarefas em produção">{data.queues.tasks}</Row>
      <Row label="Aguardando liberação">{data.queues.blocked}</Row>
      <Row label="Em conferência">{data.expedition}</Row>
      <Row label="Aguardando retirada">{data.pickupsReady}</Row>
      <Row label="Aguardando motoboy">{data.deliveries.waiting}</Row>
      <Row label="Entregas atribuídas">{data.deliveries.assigned}</Row>
      <Row label="Em rota">{data.deliveries.inRoute}</Row>
    </dl>
    <h3>Tempo médio de hoje</h3>
    <dl>
      <Row label="Cozinha">{mins(data.stationTimes?.KITCHEN?.averageSeconds)}</Row>
      <Row label="Pizzaiolos">{mins(data.stationTimes?.PIZZAIOLO?.averageSeconds)}</Row>
    </dl>
    <h3>Controle</h3>
    <dl>
      <Row label="Documentos fiscais pendentes">{data.fiscal.pending}</Row>
      <Row label="Documentos fiscais rejeitados" alert={data.fiscal.rejected>0}>{data.fiscal.rejected}</Row>
      <Row label="Dispositivos conectados">{data.devices.filter(d=>d.active).length}</Row>
    </dl>
  </section>;
}

function Queue({orders}){
  return <section aria-label="Fila atual">
    <h2>Pedidos em aberto</h2>
    {!orders.length?<p>Nenhum pedido em aberto.</p>:<table>
      <caption>Os mais antigos aparecem primeiro.</caption>
      <thead><tr><th>Pedido</th><th>Etapa</th><th>Espera</th></tr></thead>
      <tbody>{orders.map(o=><tr key={o.id}>
        <th scope="row">#{o.id} <span>{o.table_number?'Mesa '+o.table_number:channels[o.channel]||o.channel}</span></th>
        <td>{stages[o.status]||o.status}</td><td>{o.age_minutes>=60?Math.floor(o.age_minutes/60)+' h '+o.age_minutes%60+' min':o.age_minutes+' min'}</td>
      </tr>)}</tbody>
    </table>}
  </section>;
}

export default function Dashboard(){
  const [data,setData]=useState(null),[error,setError]=useState(''),[refreshing,setRefreshing]=useState(false);
  const [period,setPeriod]=useState('today'),[from,setFrom]=useState(''),[to,setTo]=useState('');
  const latest=useRef(0);
  const invalid=period==='custom'&&(!from||!to||from>to);
  const lastPeriod=useRef('period=today');
  const load=useCallback(async()=>{
    const request=++latest.current;
    const query=invalid ? lastPeriod.current : new URLSearchParams(
      period==='custom' ? {period,from,to} : {period}
    ).toString();
    setRefreshing(true);
    try {
      const {data:result}=await api.get('/staff/dashboard?'+query);
      if(request!==latest.current)return;
      lastPeriod.current=query;
      setData(result);
      setError('');
    } catch(e) {
      if(request===latest.current)setError(e.message);
    } finally {
      if(request===latest.current)setRefreshing(false);
    }
  },[invalid,period,from,to]);

  useEffect(()=>{
    if(!invalid)load();
    else setRefreshing(false);
    const id=setInterval(load,20000);
    return ()=>{latest.current++;clearInterval(id)};
  },[load,invalid]);

  return <main className="ks-dashboard-page ledger">
    <div className="ledger-tools">
      <span>{refreshing?'Atualizando…':error?'Atualização interrompida':invalid?'Aguardando datas':'Atualização automática a cada 20 segundos'}</span>
      <button onClick={()=>load()} disabled={refreshing||invalid}>Atualizar</button>
    </div>
    {error&&<div className="manager-alert" role="alert">Falha ao atualizar o painel. {error} {data&&'Exibindo a última consulta.'}</div>}
    <div className="ledger-grid">
      <div>
        <section aria-labelledby="sales-title">
          <div className="ledger-head">
            <h2 id="sales-title">Vendas pagas</h2>
            <select aria-label="Filtrar período" value={period} onChange={e=>setPeriod(e.target.value)}>{PERIODS.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select>
          </div>
          {period==='custom'&&<div className="ledger-dates">
            <label>Início <input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
            <label>Fim <input type="date" value={to} min={from||undefined} onChange={e=>setTo(e.target.value)}/></label>
          </div>}
          {invalid&&<p role="status">Escolha o início e o fim do período. Os valores exibidos são da última consulta.</p>}
          {data?<Sales data={data}/>:!error&&<p role="status">Carregando vendas…</p>}
        </section>
        {data&&<Queue orders={data.oldestOrders}/>}
      </div>
      {data&&<Live data={data}/>}
    </div>
  </main>;
}
