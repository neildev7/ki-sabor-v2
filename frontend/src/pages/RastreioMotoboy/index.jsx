import {Brand} from '../../components/House';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import './RastreioMotoboy.css';

function mapUrl(lat, lng) {
  const latitude = Number(lat), longitude = Number(lng), dx = 0.012, dy = 0.008;
  const bbox = [longitude - dx, latitude - dy, longitude + dx, latitude + dy].map((n) => n.toFixed(6)).join('%2C');
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${latitude.toFixed(6)}%2C${longitude.toFixed(6)}`;
}
const money=(c)=>(Number(c||0)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});

export default function RastreioMotoboy({ courierMode=false, user=null }) {
  return courierMode ? <CourierMap user={user}/> : <CustomerMap/>;
}

function CustomerMap(){
  const navigate = useNavigate();
  const trackingToken = sessionStorage.getItem('ks_tracking');
  const orderId = sessionStorage.getItem('ks_last_order');
  const [pedido, setPedido] = useState(null),[erro,setErro]=useState('');
  const load = useCallback(async()=>{if(!trackingToken)return;try{const{data}=await api.post('/public/track',{trackingToken});setPedido(data);setErro('')}catch(e){setErro(e.message)}},[trackingToken]);
  useEffect(()=>{load();const timer=setInterval(load,8000);return()=>clearInterval(timer)},[load]);
  const src=useMemo(()=>pedido?.courierLocation?mapUrl(pedido.courierLocation.lat,pedido.courierLocation.lng):'',[pedido]);
  return <MapShell title="Rastreio do motoboy" subtitle={orderId?`Pedido #${orderId}`:'Pedido em acompanhamento'} onBack={()=>navigate(orderId?`/status/${orderId}`:'/')} src={src} error={erro}>
    <span className="tracking-map-label">Situação</span><strong>{pedido?.deliveryStatus==='IN_ROUTE'?'Motoboy em rota':pedido?.deliveryStatus==='ASSIGNED'?'Motoboy designado':pedido?.status==='DELIVERED'?'Pedido entregue':'Aguardando saída'}</strong>{pedido?.courierLocation?.recorded_at&&<small>Última atualização: {new Date(pedido.courierLocation.recorded_at).toLocaleTimeString('pt-BR')}</small>}<p>A posição exibida é aproximada e aparece somente durante a rota.</p>
  </MapShell>
}

const methods={PIX:'Pix',CASH:'Dinheiro',CARD:'Cartão',OTHER:'Outro'};
function destination(a){
  if(!a?.street||!a?.number)return '';
  return [a.street,a.number,a.neighborhood,a.city,a.state,a.cep,'Brasil'].filter(Boolean).join(', ');
}
function mapsLink(stops){
  const points=stops.map(d=>destination(d.address));
  if(!points.length||points.includes(''))return '';
  const query=new URLSearchParams({api:'1',destination:points.pop(),travelmode:'two-wheeler'});
  if(points.length)query.set('waypoints',points.join('|'));
  return 'https://www.google.com/maps/dir/?'+query;
}

function CourierMap({user}){
  const navigate=useNavigate();
  const [items,setItems]=useState([]),[position,setPosition]=useState(null),[gps,setGps]=useState('');
  const [tab,setTab]=useState('route'),[method,setMethod]=useState('PIX');
  const [busy,setBusy]=useState(false),[ready,setReady]=useState(false),[canEstimate,setCanEstimate]=useState(false);
  const [estimate,setEstimate]=useState(null),[error,setError]=useState(''),[sync,setSync]=useState('');
  const request=useRef(0);
  const load=useCallback(async()=>{
    const seq=++request.current;
    try{
      const {data}=await api.get('/staff/delivery/mine');
      if(request.current!==seq)return;
      setItems(data.deliveries);setCanEstimate(data.routesEnabled);setSync('');setReady(true);
    }catch(e){setSync(e.message)}
  },[]);
  useEffect(()=>{load();const id=setInterval(load,8000);return()=>clearInterval(id)},[load]);
  const route=items.filter(x=>['ASSIGNED','IN_ROUTE'].includes(x.status)).sort((a,b)=>a.stop_order-b.stop_order);
  const due=items.filter(x=>x.status==='SETTLEMENT_PENDING');
  const active=route[0],started=active?.status==='IN_ROUTE';
  const demo=route.some(d=>d.address?.demo===true);
  const stamp=route.map(d=>d.id).join('.');
  useEffect(()=>{setEstimate(null);setMethod('PIX')},[stamp]);
  useEffect(()=>{
    if(!started||demo){setPosition(null);setGps('');return}
    if(!navigator.geolocation){setGps('Localização indisponível neste aparelho.');return}
    let stopped=false;
    const watch=navigator.geolocation.watchPosition(async pos=>{
      if(stopped)return;
      const next={lat:pos.coords.latitude,lng:pos.coords.longitude};
      try{
        await api.post('/staff/delivery/location',next);
        if(!stopped){setPosition(next);setGps('')}
      }catch{if(!stopped)setGps('Sem conexão para atualizar a localização.')}
    },()=>{if(!stopped)setGps('Localização indisponível. Confira a permissão de GPS.')},
    {enableHighAccuracy:true,maximumAge:10000,timeout:15000});
    return()=>{stopped=true;navigator.geolocation.clearWatch(watch)};
  },[started,demo]);
  async function run(action){
    if(!active||busy)return;
    if(action==='deliver'&&!window.confirm('Pedido #'+active.order_id+' entregue e '+money(active.total_cents)+' recebido em '+methods[method]+'?'))return;
    setBusy(true);setError('');
    try{
      if(action==='route'){
        const {data}=await api.post('/staff/delivery/route',{});
        setEstimate({...data,stamp});
      }else{
        await api.post(`/staff/delivery/${active.id}/${action}`,action==='deliver'?{method,amountCents:Number(active.total_cents)}:{});
        await load();
        if(action==='deliver'&&route.length===1)setTab('due');
      }
    }catch(e){setError(e.message)}finally{setBusy(false)}
  }
  async function sair(){try{await api.post('/auth/logout',{})}catch(e){if(e.status!==401){window.alert('Não foi possível encerrar a sessão. Confira a conexão e tente sair novamente.');return;}}api.clearCsrf();navigate('/login',{replace:true})}
  const a=active?.address||{},link=mapsLink(route);
  return <div className="rider">
    <header><Brand/><span>{user?.name}</span><button onClick={sair}>Sair</button></header>
    <main>
      <div className="rider-heading"><small>MOTOBOY</small><h1>Entregas</h1></div>
      <nav className="pos-tabs" aria-label="Entregas">
        <button aria-pressed={tab==='route'} onClick={()=>setTab('route')}>Minha rota <b>{route.length}</b></button>
        <button aria-pressed={tab==='due'} onClick={()=>setTab('due')}>Acertos <b>{due.length}</b></button>
      </nav>
      {(error||sync)&&<div className="house-error" role="alert">{error||sync} <button onClick={()=>{setError('');load()}}>Atualizar</button></div>}
      {!ready&&!sync&&<p>Buscando entregas…</p>}
      {ready&&tab==='due'&&<section className="pos-card">
        <h2>Caixa da frente</h2>
        {due.length?<><p>Aguardando a confirmação do caixa.</p>{due.map(d=><div className="pos-line" key={d.id}>
          <span>Pedido #{d.order_id}<small>{methods[d.received_method]}</small></span><b>{money(d.received_cents)}</b>
        </div>)}<div className="pos-line"><strong>Total a conferir</strong><b>{money(due.reduce((n,d)=>n+Number(d.received_cents),0))}</b></div></>:<p>Nenhum acerto pendente.</p>}
      </section>}
      {ready&&tab==='route'&&(!active?<section className="pos-card rider-empty">
        <svg width="82" height="68" viewBox="0 0 82 68" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 31c-5-6-11-12-11-18a11 11 0 1 1 22 0c0 6-6 12-11 18Z"/><circle cx="18" cy="13" r="3"/>
          <path d="M18 39a9 9 0 0 0 0 18h26c20 0 1-28 18-28" strokeDasharray="4 6"/><circle cx="69" cy="28" r="6" fill="#f3c778"/>
        </svg>
        <h2>Aguardando uma rota</h2><p>Quando o caixa da frente enviar os pedidos, os endereços vão aparecer aqui.</p><button onClick={load}>Atualizar</button>
      </section>:<div className="rider-grid">
        <section className="pos-card rider-next">
          <div className="rider-meta"><span>{started?'Em rota':'Aguardando saída'}</span>Pedido #{active.order_id}</div>
          <h2>{a.street?[a.street,a.number].filter(Boolean).join(', '):'Confira o endereço com o caixa'}</h2>
          <p>{[a.neighborhood,a.city,a.state].filter(Boolean).join(' · ')}</p>
          {a.complement&&<p>{a.complement}</p>}{a.reference&&<p>Referência: {a.reference}</p>}
          <div className="pos-line"><strong>{active.customer_name||'Cliente'}</strong>
            {active.customer_phone&&<a href={'tel:'+String(active.customer_phone).replace(/\D/g,'')}>Ligar</a>}
          </div>
          {link&&<a className="rider-maps" target="_blank" rel="noreferrer" href={link}>Abrir {route.length>1?'rota':'destino'} no Google Maps ↗</a>}
          {!started&&!demo&&canEstimate&&<button disabled={busy} onClick={()=>run('route')}>Calcular trajeto da pizzaria</button>}
          {estimate?.stamp===stamp&&<p role="status">{estimate.available?(estimate.distanceMeters/1000).toLocaleString('pt-BR',{maximumFractionDigits:1})+' km · cerca de '+Math.ceil(estimate.durationSeconds/60)+' min desde a pizzaria':'Estimativa indisponível. Abra o trajeto no Maps.'}</p>}
          {demo&&<p>Rota de demonstração. GPS desligado.</p>}
          {started&&!demo&&<p>{gps||(position?'Localização ativa':'Buscando sinal de GPS…')}</p>}
          <div className="pos-line"><span>Valor a receber</span><b>{money(active.total_cents)}</b></div>
          {started&&<label>Forma de pagamento<select value={method} onChange={e=>setMethod(e.target.value)}>{Object.entries(methods).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>}
          <button className="pos-primary" disabled={busy||!!sync} onClick={()=>run(started?'deliver':'start')}>{busy?'Aguarde…':started?'Confirmar entrega':'Iniciar rota'}</button>
        </section>
        <aside className="pos-card"><h2>Paradas restantes</h2>
          {route.map(d=><div className="pos-line" key={d.id}><b>{d.stop_order}</b><span>#{d.order_id} · {d.address?.street}, {d.address?.number}<small>{d.address?.neighborhood}</small></span></div>)}
          {position&&started&&!demo&&<iframe title="Sua posição na rota" loading="lazy" referrerPolicy="no-referrer" src={mapUrl(position.lat,position.lng)}/>}
        </aside>
      </div>)}
    </main>
  </div>
}

function MapShell({title,subtitle,onBack,src,error,children,liveLabel='Atualização ao vivo',backLabel='Voltar'}){
 return <div className="tracking-map-screen"><header className="tracking-map-header"><button className="tracking-back" onClick={onBack}>{backLabel}</button><div><h1>{title}</h1><p>{subtitle}</p></div><span className="tracking-live">{liveLabel}</span></header>{error&&<div className="tracking-map-alert" role="alert">{error}</div>}<main className="tracking-map-main">{src?<iframe className="tracking-map-frame" src={src} title="Mapa com a localização atual do motoboy" loading="eager" referrerPolicy="strict-origin-when-cross-origin"/>:<div className="tracking-map-waiting"><Brand/><h2>Localização ainda não disponível</h2><p>O mapa aparece assim que houver uma rota ativa e a localização estiver disponível.</p></div>}<section className="tracking-map-card">{children}</section></main></div>
}
