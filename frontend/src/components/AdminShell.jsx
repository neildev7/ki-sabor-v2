import {Brand as Marca} from './House';
import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import api from '../services/api';
import './AdminShell.css';

const PATHS = {
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>,
  dashboard: <><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 10h18M10 10v11"/></>,
  receipt: <><path d="M4 3h16v18l-4-2-4 2-4-2-4 2V3Z"/><path d="M8 8h8M8 12h8M8 16h4"/></>,
  kitchen: <><path d="M4 14h16M5 18h14M6 14a6 6 0 0 1 12 0M12 8V5M9 5h6"/></>,
  wallet: <><rect x="3" y="6" width="18" height="15" rx="2"/><path d="M3 9V5a2 2 0 0 1 2-2h13M16 15h5"/><circle cx="16" cy="15" r="1"/></>,
  users: <><circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 5v1"/></>,
  settings: <><circle cx="12" cy="12" r="3"/><path d="M19 13v-2l2-1-2-4-2 1-2-2V3H9v2L7 7 5 6l-2 4 2 1v2l-2 1 2 4 2-1 2 2v2h6v-2l2-2 2 1 2-4-2-1Z"/></>,
  bike: <><circle cx="5" cy="17" r="3"/><circle cx="19" cy="17" r="3"/><path d="M8 17h4l-3-7h5l5 7M14 10l2-3h3M8 10H5"/></>,
  menu: <><path d="M4 6h16M4 12h16M4 18h16"/></>,
  arrow: <><path d="M5 12h14m-6-6 6 6-6 6"/></>,
  plus: <><path d="M12 5v14M5 12h14"/></>,
  refresh: <><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.5 9a7 7 0 0 1 12-2L20 12M4 12l2.5 5a7 7 0 0 0 12-2"/></>,
  chevron: <><path d="m9 18 6-6-6-6"/></>,
  logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></>,
  check: <><path d="m5 12 4 4L19 6"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  map: <><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6ZM9 3v15m6-12v15"/></>,
  trend: <><path d="m3 17 6-6 4 4 8-8M15 7h6v6"/></>,
  search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></>,
  message: <><path d="M20 11.5a7.5 7.5 0 0 1-8 7.5 8.4 8.4 0 0 1-3.5-.8L4 20l1.6-4A7.5 7.5 0 1 1 20 11.5Z"/><path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01"/></>,
  phone: <><rect x="6.5" y="2.5" width="11" height="19" rx="2"/><path d="M10 5h4M11 18h2"/></>,
  spark: <><path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3Z"/><path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z"/></>,
};
export function Ico({name: nome, size: tamanho=19, ...rest}) { return <svg viewBox="0 0 24 24" width={tamanho} height={tamanho} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>{PATHS[nome]||PATHS.grid}</svg>; }

// Cada sessão apresenta apenas o ambiente da função. O dashboard pertence à gerência.
const itens = [
  {label:'Visão geral',path:'/dashboard',icon:'dashboard',roles:['MANAGER'],group:'GERÊNCIA'},
  {label:'Gerenciar pizzaria',path:'/gerencia',icon:'settings',roles:['MANAGER'],group:'GERÊNCIA'},
  {label:'Técnico',path:'/tecnico',icon:'grid',roles:['MANAGER'],group:'GERÊNCIA'},
  {label:'Clientes',path:'/clientes',icon:'users',roles:['MANAGER'],group:'GERÊNCIA'},
  {label:'Cardápio público',path:'/solucoes',icon:'receipt',roles:['MANAGER','CASHIER'],group:'PIZZARIA'},
  {label:'Caixa',path:'/caixa',icon:'wallet',roles:['CASHIER'],group:'CAIXA'},
  {label:'Registrar pedido',path:'/novo-pedido',icon:'plus',roles:['CASHIER'],group:'CAIXA'},
];
const nomes = {'/dashboard':['Visão geral','Indicadores e desempenho'], '/tecnico':['Técnico','Estado, integrações e erros'], '/novo-pedido':['Novo pedido','Atendimento e vendas'], '/caixa':['Caixa','Operação e turnos'], '/cozinha':['Produção','Painel de cozinha'], '/pizzaiolos':['Pizzaiolos','Estação de montagem'], '/clientes':['Clientes','Relacionamento'], '/gerencia':['Gerência','Configurações e equipe'], '/simulacao-entregas':['Entregas','Simulação de mapa • Lorena/SP'], '/motoboy':['Minhas entregas','Rota do entregador']};
const roleNames = {MANAGER:'Administrador', CASHIER:'Operador de caixa', KITCHEN:'Cozinha', PIZZAIOLO:'Pizzaiolo', COURIER:'Entregador'};

function EstruturaAdministrativa({user: usuario,children: filhos}) {
  const localizacao=useLocation(), navegar=useNavigate();
  const [aberto,setOpen]=useState(false),[horario,definirHorario]=useState(new Date());
  const opener=useRef(null),closer=useRef(null);
  useEffect(()=>{
    if(!aberto)return;
    closer.current?.focus();
    function escape(evento){
      if(evento.key==='Escape'){
        setOpen(false);
        opener.current?.focus();
      }
    }
    document.addEventListener('keydown',escape);
    return ()=>document.removeEventListener('keydown',escape);
  },[aberto]);
  useEffect(()=>{setOpen(false)},[localizacao.pathname]);
  useEffect(()=>{const id=setInterval(()=>definirHorario(new Date()),30000);return()=>clearInterval(id)},[]);
  const [titulo,descricao]=nomes[localizacao.pathname]||['Ki Sabor','Central de operações'];
  async function exit(){try{await api.post('/auth/logout',{})}catch(e){if(e.status!==401){window.alert('Não foi possível encerrar a sessão. Confira a conexão e tente sair novamente.');return;}}api.clearCsrf();navegar('/login',{replace:true})}
  return (
    <div className="ks-admin">
      <div className={`ks-mobile-backdrop ${aberto?'open':''}`} onClick={()=>setOpen(false)}/>
      <aside id="staff-navigation" className={`ks-sidebar ${aberto?'open':''}`}>
        <NavLink to={usuario?.role==='MANAGER'?'/dashboard':'/caixa'} className="ks-brand" aria-label="Ki Sabor, início"><Marca/></NavLink>
        <button type="button" ref={closer} className="staff-close" aria-label="Fechar menu" onClick={()=>{setOpen(false);opener.current?.focus()}}>×</button>
        <div className="ks-sidebar-divider"/>
        <nav className="ks-navigation" aria-label="Menu administrativo">{['GERÊNCIA','CAIXA','PIZZARIA'].map(grupo=>{const groupItems=itens.filter(i=>i.group===grupo&&i.roles.includes(usuario?.role));return groupItems.length?<div className="ks-menu-group" key={grupo}><span className="ks-menu-label">{grupo}</span>{groupItems.map(item=><NavLink key={item.path} to={item.path} onClick={()=>setOpen(false)} className={({isActive})=>`ks-menu-link ${isActive?'active':''}`}><Ico name={item.icon} size={18}/><span>{item.label}</span></NavLink>)}</div>:null;})}</nav>
        <div className="ks-sidebar-bottom"><button className="house-link" onClick={exit}><Ico name="logout" size={18}/>Sair da conta</button></div>
      </aside>
      <div className="ks-admin-body">
        <header className="ks-appbar"><div className="ks-appbar-heading"><button className="ks-hamburger" type="button" ref={opener} aria-label="Abrir menu" aria-controls="staff-navigation" aria-expanded={aberto} onClick={()=>setOpen(o=>!o)}><Ico name="menu"/></button><div className="ks-breadcrumb"><b>{descricao}</b></div></div><div className="ks-appbar-actions"><span className="ks-clock">{horario.toLocaleDateString('pt-BR',{day:'2-digit',month:'short'})} · {horario.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</span><div className="ks-profile"><span><strong>{usuario?.name||'Operador'}</strong><small>{roleNames[usuario?.role]||'Equipe'}</small></span></div><button className="ks-logout" aria-label="Encerrar sessão" title="Sair com segurança" onClick={exit}><Ico name="logout" size={18}/></button></div></header>
        <div className="ks-page-subheader"><div><h1>{titulo}</h1></div>{usuario?.role==='CASHIER'&&localizacao.pathname!=='/novo-pedido'&&<NavLink className="ks-primary-link" to="/novo-pedido"><Ico name="plus" size={17}/> Novo pedido</NavLink>}</div>
        <div className="ks-page-content">{filhos}</div>
      </div>
    </div>
  );
}

export { EstruturaAdministrativa as default };
