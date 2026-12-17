import { useMemo, useState } from 'react';
import { Ico } from '../../components/AdminShell';
import './SimulacaoEntregas.css';

/* DEMONSTRAÇÃO ISOLADA: NÃO consulta dados pessoais, pedidos ou GPS reais. */
const BBOX = {west:-45.152,east:-45.094,north:-22.705,south:-22.758};
const riders = [
  {id:'M01',name:'Rafael Mendes',tag:'RM',district:'Centro',order:'SIM-2041',speed:'28 km/h',color:'#5b7e3b',waypoints:[[-45.130,-22.730],[-45.125,-22.732],[-45.117,-22.732],[-45.115,-22.726],[-45.108,-22.723],[-45.110,-22.715]]},
  {id:'M02',name:'Bruno Oliveira',tag:'BO',district:'Vila Geny',order:'SIM-2042',speed:'24 km/h',color:'#bd7a35',waypoints:[[-45.121,-22.740],[-45.116,-22.736],[-45.110,-22.735],[-45.107,-22.731],[-45.100,-22.730],[-45.102,-22.723]]},
  {id:'M03',name:'Lucas Ferreira',tag:'LF',district:'Vila Hepacaré',order:'SIM-2043',speed:'31 km/h',color:'#547f9a',waypoints:[[-45.126,-22.728],[-45.131,-22.733],[-45.136,-22.740],[-45.140,-22.741],[-45.145,-22.746],[-45.135,-22.748]]},
  {id:'M04',name:'Diego Santos',tag:'DS',district:'Nova Lorena',order:'SIM-2044',speed:'0 km/h',color:'#8b7295',waypoints:[[-45.119,-22.725],[-45.114,-22.723],[-45.112,-22.720],[-45.115,-22.716],[-45.119,-22.713],[-45.120,-22.708]]},
];
const routes = riders.map((r,i)=>({...r,offset:i*.21}));
const frameUrl=`https://www.openstreetmap.org/export/embed.html?bbox=${BBOX.west}%2C${BBOX.south}%2C${BBOX.east}%2C${BBOX.north}&layer=mapnik`;
function pct([lng,lat]) {return {x:100*(lng-BBOX.west)/(BBOX.east-BBOX.west), y:100*(BBOX.north-lat)/(BBOX.north-BBOX.south)}};
function posicao(r,t) {const total=r.waypoints.length-1;const k=(((t/95)+r.offset)%1)*total;const index=Math.floor(k);const a=r.waypoints[index];const b=r.waypoints[Math.min(index+1,total)];return pct([a[0]+(b[0]-a[0])*(k-index),a[1]+(b[1]-a[1])*(k-index)]);}
export default function SimulacaoEntregas(){
  const [playing,setPlaying]=useState(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches),[speed,setSpeed]=useState(1),[epoch,setEpoch]=useState(0),[selecionado,definirSelecao]=useState('M01'),[filtro,definirFiltro]=useState('all'),[showRoutes,setShowRoutes]=useState(true);
  const ativo = routes.find(r=>r.id===selecionado)||routes[0];
  const visivel=useMemo(()=>routes.filter(r=>filtro==='all'||(filtro==='moving'?r.id!=='M04':r.id==='M04')),[filtro]);
  return (
    <div className="demo-delivery-page">
      <div className="demo-info-banner"><span className="demo-pill"><span/> AMBIENTE DE DEMONSTRAÇÃO</span><span>Entregadores, pedidos e trajetos fictícios. Nenhuma localização real é coletada ou transmitida.</span></div>
      <div className="demo-summary-grid">
        <div className="demo-summary"><span>Motoboys simulados</span><strong>04</strong><small>Dados de demonstração</small></div>
        <div className="demo-summary"><span>Em movimento</span><strong>03</strong><small>Rotas animadas</small></div>
        <div className="demo-summary"><span>Em espera</span><strong>01</strong><small>Aguardando saída</small></div>
        <div className="demo-summary"><span>Área ilustrada</span><strong>Lorena</strong><small>São Paulo, Brasil</small></div>
      </div>
      <div className="demo-layout">
        <section className="demo-map-panel"><div className="demo-panel-head"><div><h2>Mapa operacional</h2><p>Posições simuladas sobre a região urbana de Lorena/SP</p></div><div className="demo-map-actions"><button type="button" onClick={()=>setPlaying(!playing)}>{playing?'Pausar':'Retomar'}</button><button type="button" onClick={()=>setSpeed(x=>x===1?2:1)}>{speed}×</button><button type="button" onClick={()=>setShowRoutes(x=>!x)}>{showRoutes?'Ocultar rotas':'Ver rotas'}</button><button type="button" onClick={()=>setEpoch(x=>x+1)} title="Reiniciar simulação"><Ico name="refresh" size={16}/></button></div></div>
          <div className={`demo-map-area ${playing?'':'paused'} ${speed===2?'double-speed':''}`} key={epoch}><div className="demo-map-fallback"><span>CENTRO DE LORENA</span><div className="demo-fallback-road a"/><div className="demo-fallback-road b"/><div className="demo-fallback-road c"/><div className="demo-fallback-road d"/><div className="demo-fallback-road e"/><div className="demo-fallback-road f"/></div><iframe title="Mapa geográfico de Lorena, São Paulo, OpenStreetMap" src={frameUrl} referrerPolicy="strict-origin-when-cross-origin" loading="lazy"/>
            {showRoutes&&<svg className="demo-route-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{routes.map(r=><polyline key={r.id} fill="none" stroke={r.color} strokeWidth=".43" strokeDasharray="1 1.2" opacity={selecionado===r.id?.8:.35} points={r.waypoints.map(w=>{const p=pct(w);return `${p.x},${p.y}`}).join(' ')}/>)}</svg>}
            {routes.map(r=>{return <button key={r.id} title={`${r.name}, ${r.district} (simulação)`} className={`demo-moto-pin rider-${r.id.toLowerCase()} ${selecionado===r.id?'chosen':''} ${r.id==='M04'?'idle':''}`} onClick={()=>definirSelecao(r.id)}><span className="demo-moto-icon"><Ico name="bike" size={22}/></span><span className="demo-moto-name">{r.name.split(' ')[0]}</span></button>;})}
            <div className="demo-map-overlay-label"><span className="demo-live-dot"/> RODANDO EM SIMULAÇÃO</div>
            <div className="demo-map-attribution">© OpenStreetMap contributors · Percursos e posições ilustrativos</div>
          </div>
          <div className="demo-map-bottom"><div><span className="demo-map-legend-dot green"/> Em movimento <span className="demo-map-legend-dot gray"/> Parado</div><span>Visualização ilustrativa, sem GPS real</span></div>
        </section>
        <aside className="demo-riders-panel"><div className="demo-panel-head"><div><h2>Equipe de entregas</h2><p>4 perfis fictícios</p></div><span className="demo-head-count">04</span></div><div className="demo-segmented"><button onClick={()=>definirFiltro('all')} className={filtro==='all'?'active':''}>Todos</button><button onClick={()=>definirFiltro('moving')} className={filtro==='moving'?'active':''}>Em rota</button><button onClick={()=>definirFiltro('idle')} className={filtro==='idle'?'active':''}>Parado</button></div><div className="demo-riders-list">{visivel.map(r=><button className={`demo-rider-item ${selecionado===r.id?'selected':''}`} onClick={()=>definirSelecao(r.id)} key={r.id}><span className={`demo-rider-avatar rider-color-${r.id.toLowerCase()}`}>{r.tag}</span><span className="demo-rider-text"><strong>{r.name}</strong><small><span className={r.id==='M04'?'status-idle':'status-route'}/> {r.id==='M04'?'Aguardando pedido':`Rota em ${r.district}`}</small></span><Ico name="chevron" size={16}/></button>)}</div><div className="demo-detail"><div className="demo-detail-label">PERFIL SIMULADO · {ativo.id}</div><h3>{ativo.name}</h3><div><span>Pedido demonstrativo</span><strong>{ativo.order}</strong></div><div><span>Área do trajeto</span><strong>{ativo.district}</strong></div><div><span>Status</span><strong>{ativo.id==='M04'?'Em espera':'Em movimento'}</strong></div><div><span>Velocidade indicada</span><strong>{ativo.speed} (fictícia)</strong></div><div><span>Trecho da rota</span><strong>{ativo.waypoints.length-1} segmentos ilustrativos</strong></div><p>Esta simulação é independente do módulo real de entregas e não altera pedidos ou o caixa.</p></div><div className="demo-training-panel"><strong>Etapas desta simulação</strong><ol><li><span>01</span> Saída fictícia da pizzaria</li><li><span>02</span> Deslocamento ilustrado no mapa</li><li><span>03</span> Chegada simulada ao bairro</li></ol><small>O mapa não informa tempo real, velocidade medida nem confirmação de entrega.</small></div></aside>
      </div>
    </div>
  );
}
