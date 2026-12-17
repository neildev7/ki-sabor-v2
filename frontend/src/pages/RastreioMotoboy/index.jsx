import {Brand as Marca} from '../../components/House';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import './RastreioMotoboy.css';

function mapUrl(lat, lng) {
  const latitude = Number(lat), longitude = Number(lng), dx = 0.012, dy = 0.008;
  const bbox = [longitude - dx, latitude - dy, longitude + dx, latitude + dy].map((n) => n.toFixed(6)).join('%2C');
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${latitude.toFixed(6)}%2C${longitude.toFixed(6)}`;
}
const formatarReais=(c)=>(Number(c||0)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});

export default function RastreioMotoboy({ courierMode=false, user: usuario=null }) {
  return courierMode ? <CourierMap user={usuario}/> : <CustomerMap/>;
}

function CustomerMap(){
  const navegar = useNavigate();
  const tokenRastreio = sessionStorage.getItem('ks_tracking');
  const pedidoId = sessionStorage.getItem('ks_last_order');
  const [pedido, setPedido] = useState(null),[erro,setErro]=useState('');
  const carregar = useCallback(async()=>{if(!tokenRastreio)return;try{const{data: dados}=await api.post('/public/track',{trackingToken: tokenRastreio});setPedido(dados);setErro('')}catch(e){setErro(e.message)}},[tokenRastreio]);
  useEffect(()=>{carregar();const temporizador=setInterval(carregar,8000);return ()=>clearInterval(temporizador);},[carregar]);
  const fonte=useMemo(()=>pedido?.courierLocation?mapUrl(pedido.courierLocation.lat,pedido.courierLocation.lng):'',[pedido]);
  return (
    <MapShell title="Rastreio do motoboy" subtitle={pedidoId?`Pedido #${pedidoId}`:'Pedido em acompanhamento'} onBack={()=>navegar(pedidoId?`/status/${pedidoId}`:'/')} src={fonte} error={erro}>
      <span className="tracking-map-label">Situação</span><strong>{pedido?.deliveryStatus==='IN_ROUTE'?'Motoboy em rota':pedido?.deliveryStatus==='ASSIGNED'?'Motoboy designado':pedido?.status==='DELIVERED'?'Pedido entregue':'Aguardando saída'}</strong>{pedido?.courierLocation?.recorded_at&&<small>Última atualização: {new Date(pedido.courierLocation.recorded_at).toLocaleTimeString('pt-BR')}</small>}<p>A posição exibida é aproximada e aparece somente durante a rota.</p>
    </MapShell>
  );
}

const methods={PIX:'Pix',CASH:'Dinheiro',CARD:'Cartão',OTHER:'Outro'};
function destino(a){
  if(!a?.street||!a?.number)return '';
  return [a.street,a.number,a.neighborhood,a.city,a.state,a.cep,'Brasil'].filter(Boolean).join(', ');
}
function mapsLink(paradas){
  const points=paradas.map(d=>destino(d.address));
  if(!points.length||points.includes(''))return '';
  const consulta=new URLSearchParams({api:'1',destination:points.pop(),travelmode:'two-wheeler'});
  if(points.length)consulta.set('waypoints',points.join('|'));
  return 'https://www.google.com/maps/dir/?'+consulta;
}

function CourierMap({user: usuario}){
  const navegar=useNavigate();
  const [itens,definirItens]=useState([]),[posicao,setPosition]=useState(null),[gps,setGps]=useState('');
  const [aba,definirAba]=useState('route'),[metodo,setMethod]=useState('PIX');
  const [ocupado,definirOcupado]=useState(false),[pronto,setReady]=useState(false),[canEstimate,setCanEstimate]=useState(false);
  const [estimate,setEstimate]=useState(null),[error,definirErro]=useState(''),[sync,setSync]=useState('');
  const solicitar=useRef(0);
  const carregar=useCallback(async()=>{
    const seq=++solicitar.current;
    try{
      const {data: dados}=await api.get('/staff/delivery/mine');
      if(solicitar.current!==seq)return;
      definirItens(dados.deliveries);setCanEstimate(dados.routesEnabled);setSync('');setReady(true);
    }catch(e){setSync(e.message)}
  },[]);
  useEffect(()=>{carregar();const id=setInterval(carregar,8000);return()=>clearInterval(id)},[carregar]);
  const rota=itens.filter(x=>['ASSIGNED','IN_ROUTE'].includes(x.status)).sort((a,b)=>a.stop_order-b.stop_order);
  const valorDevido=itens.filter(x=>x.status==='SETTLEMENT_PENDING');
  const ativo=rota[0],iniciado=ativo?.status==='IN_ROUTE';
  const simulado=rota.some(d=>d.address?.demo===true);
  const stamp=rota.map(d=>d.id).join('.');
  useEffect(()=>{setEstimate(null);setMethod('PIX')},[stamp]);
  useEffect(()=>{
    if(!iniciado||simulado){setPosition(null);setGps('');return}
    if(!navigator.geolocation){setGps('Localização indisponível neste aparelho.');return}
    let stopped=false;
    const watch=navigator.geolocation.watchPosition(async pos=>{
      if(stopped)return;
      const proximo={lat:pos.coords.latitude,lng:pos.coords.longitude};
      try{
        await api.post('/staff/delivery/location',proximo);
        if(!stopped){setPosition(proximo);setGps('')}
      }catch{if(!stopped)setGps('Sem conexão para atualizar a localização.')}
    },()=>{if(!stopped)setGps('Localização indisponível. Confira a permissão de GPS.')},
    {enableHighAccuracy:true,maximumAge:10000,timeout:15000});
    return()=>{stopped=true;navigator.geolocation.clearWatch(watch)};
  },[iniciado,simulado]);
  async function run(acao){
    if(!ativo||ocupado)return;
    if(acao==='deliver'&&!window.confirm('Pedido #'+ativo.order_id+' entregue e '+formatarReais(ativo.total_cents)+' recebido em '+methods[metodo]+'?'))return;
    definirOcupado(true);definirErro('');
    try{
      if(acao==='route'){
        const {data: dados}=await api.post('/staff/delivery/route',{});
        setEstimate({...dados,stamp});
      }else{
        await api.post(`/staff/delivery/${ativo.id}/${acao}`,acao==='deliver'?{method: metodo,amountCents:Number(ativo.total_cents)}:{});
        await carregar();
        if(acao==='deliver'&&rota.length===1)definirAba('due');
      }
    }catch(e){definirErro(e.message)}finally{definirOcupado(false)}
  }
  async function sair(){try{await api.post('/auth/logout',{})}catch(e){if(e.status!==401){window.alert('Não foi possível encerrar a sessão. Confira a conexão e tente sair novamente.');return;}}api.clearCsrf();navegar('/login',{replace:true})}
  const a=ativo?.address||{},link=mapsLink(rota);
  return (
    <div className="rider">
      <header><Marca/><span>{usuario?.name}</span><button onClick={sair}>Sair</button></header>
      <main>
        <div className="rider-heading"><small>MOTOBOY</small><h1>Entregas</h1></div>
        <nav className="pos-tabs" aria-label="Entregas">
          <button aria-pressed={aba==='route'} onClick={()=>definirAba('route')}>Minha rota <b>{rota.length}</b></button>
          <button aria-pressed={aba==='due'} onClick={()=>definirAba('due')}>Acertos <b>{valorDevido.length}</b></button>
        </nav>
        {(error||sync)&&<div className="house-error" role="alert">{error||sync} <button onClick={()=>{definirErro('');carregar()}}>Atualizar</button></div>}
        {!pronto&&!sync&&<p>Buscando entregas…</p>}
        {pronto&&aba==='due'&&<section className="pos-card">
          <h2>Caixa da frente</h2>
          {valorDevido.length?<><p>Aguardando a confirmação do caixa.</p>{valorDevido.map(d=><div className="pos-line" key={d.id}>
            <span>Pedido #{d.order_id}<small>{methods[d.received_method]}</small></span><b>{formatarReais(d.received_cents)}</b>
          </div>)}<div className="pos-line"><strong>Total a conferir</strong><b>{formatarReais(valorDevido.reduce((n,d)=>n+Number(d.received_cents),0))}</b></div></>:<p>Nenhum acerto pendente.</p>}
        </section>}
        {pronto&&aba==='route'&&(!ativo?<section className="pos-card rider-empty">
          <svg width="82" height="68" viewBox="0 0 82 68" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M18 31c-5-6-11-12-11-18a11 11 0 1 1 22 0c0 6-6 12-11 18Z"/><circle cx="18" cy="13" r="3"/>
            <path d="M18 39a9 9 0 0 0 0 18h26c20 0 1-28 18-28" strokeDasharray="4 6"/><circle cx="69" cy="28" r="6" fill="#f3c778"/>
          </svg>
          <h2>Aguardando uma rota</h2><p>Quando o caixa da frente enviar os pedidos, os endereços vão aparecer aqui.</p><button onClick={carregar}>Atualizar</button>
        </section>:<div className="rider-grid">
          <section className="pos-card rider-next">
            <div className="rider-meta"><span>{iniciado?'Em rota':'Aguardando saída'}</span>Pedido #{ativo.order_id}</div>
            <h2>{a.street?[a.street,a.number].filter(Boolean).join(', '):'Confira o endereço com o caixa'}</h2>
            <p>{[a.neighborhood,a.city,a.state].filter(Boolean).join(' · ')}</p>
            {a.complement&&<p>{a.complement}</p>}{a.reference&&<p>Referência: {a.reference}</p>}
            <div className="pos-line"><strong>{ativo.customer_name||'Cliente'}</strong>
              {ativo.customer_phone&&<a href={'tel:'+String(ativo.customer_phone).replace(/\D/g,'')}>Ligar</a>}
            </div>
            {link&&<a className="rider-maps" target="_blank" rel="noreferrer" href={link}>Abrir {rota.length>1?'rota':'destino'} no Google Maps ↗</a>}
            {!iniciado&&!simulado&&canEstimate&&<button disabled={ocupado} onClick={()=>run('route')}>Calcular trajeto da pizzaria</button>}
            {estimate?.stamp===stamp&&<p role="status">{estimate.available?(estimate.distanceMeters/1000).toLocaleString('pt-BR',{maximumFractionDigits:1})+' km · cerca de '+Math.ceil(estimate.durationSeconds/60)+' min desde a pizzaria':'Estimativa indisponível. Abra o trajeto no Maps.'}</p>}
            {simulado&&<p>Rota de demonstração. GPS desligado.</p>}
            {iniciado&&!simulado&&<p>{gps||(posicao?'Localização ativa':'Buscando sinal de GPS…')}</p>}
            <div className="pos-line"><span>Valor a receber</span><b>{formatarReais(ativo.total_cents)}</b></div>
            {iniciado&&<label>Forma de pagamento<select value={metodo} onChange={e=>setMethod(e.target.value)}>{Object.entries(methods).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>}
            <button className="pos-primary" disabled={ocupado||!!sync} onClick={()=>run(iniciado?'deliver':'start')}>{ocupado?'Aguarde…':iniciado?'Confirmar entrega':'Iniciar rota'}</button>
          </section>
          <aside className="pos-card"><h2>Paradas restantes</h2>
            {rota.map(d=><div className="pos-line" key={d.id}><b>{d.stop_order}</b><span>#{d.order_id} · {d.address?.street}, {d.address?.number}<small>{d.address?.neighborhood}</small></span></div>)}
            {posicao&&iniciado&&!simulado&&<iframe title="Sua posição na rota" loading="lazy" referrerPolicy="no-referrer" src={mapUrl(posicao.lat,posicao.lng)}/>}
          </aside>
        </div>)}
      </main>
    </div>
  );
}

function MapShell({title: titulo,subtitle,onBack,src: fonte,error,children: filhos,liveLabel='Atualização ao vivo',backLabel='Voltar'}){
 return <div className="tracking-map-screen"><header className="tracking-map-header"><button className="tracking-back" onClick={onBack}>{backLabel}</button><div><h1>{titulo}</h1><p>{subtitle}</p></div><span className="tracking-live">{liveLabel}</span></header>{error&&<div className="tracking-map-alert" role="alert">{error}</div>}<main className="tracking-map-main">{fonte?<iframe className="tracking-map-frame" src={fonte} title="Mapa com a localização atual do motoboy" loading="eager" referrerPolicy="strict-origin-when-cross-origin"/>:<div className="tracking-map-waiting"><Marca/><h2>Localização ainda não disponível</h2><p>O mapa aparece assim que houver uma rota ativa e a localização estiver disponível.</p></div>}<section className="tracking-map-card">{filhos}</section></main></div>;
}
