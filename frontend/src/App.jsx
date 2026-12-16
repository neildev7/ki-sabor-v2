import { useEffect, useLayoutEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Link, useNavigate, useLocation } from 'react-router-dom';
import api from './services/api';
import {OvenLoading} from './components/House';
import AdminShell from './components/AdminShell';
import StationShell from './components/StationShell';
import './professional.css';
import Home from './pages/Home';
import AtendimentoMesa from './pages/AtendimentoMesa';
import Cardapio from './pages/Cardapio';
import ResumoPedido from './pages/ResumoPedido';
import Status from './pages/Status';
import Cozinha from './pages/Cozinha';
import ContaMesa from './pages/ContaMesa';
import Caixa from './pages/Caixa';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Gerencia from './pages/Gerencia';
import Clientes from './pages/Clientes';
import NovoPedido from './pages/NovoPedido';
import RastreioMotoboy from './pages/RastreioMotoboy';
import Solucoes from './pages/Solucoes';
import Garcom from './pages/Garcom';
import Expedicao from './pages/Expedicao';
import Privacidade from './pages/Privacidade';

const ROLE_HOME = {
  MANAGER: '/dashboard',
  CASHIER: '/caixa',
  KITCHEN: '/cozinha',
  PIZZAIOLO: '/pizzaiolos',
  BAR: '/bar',
  EXPEDITION: '/expedicao',
  WAITER: '/garcom',
  COURIER: '/motoboy',
};

const DEVICE_TYPE = {
  MANAGER: 'PDV',
  CASHIER: 'PDV',
  KITCHEN: 'KITCHEN',
  PIZZAIOLO: 'PIZZAIOLO',
  BAR: 'BAR',
  EXPEDITION: 'EXPEDITION',
  WAITER: 'WAITER',
  COURIER: 'COURIER',
};

function RotaProtegida({ children, roles }) {
  const [state, setState] = useState({ loading: true, user: null });

  useEffect(() => {
    let active = true;
    api.get('/auth/session')
      .then(({ data }) => active && setState({ loading: false, user: data.user }))
      .catch(() => active && setState({ loading: false, user: null }));
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!state.user) return undefined;
    const type = DEVICE_TYPE[state.user.role];
    if (!type) return undefined;
    let deviceId = sessionStorage.getItem('ks_device_id');
    if (!deviceId) {
      deviceId = crypto.randomUUID();
      sessionStorage.setItem('ks_device_id', deviceId);
    }
    const beat = () => api.post('/staff/operations/heartbeat', { deviceType: type, deviceId }).catch(() => {});
    beat();
    const interval = setInterval(beat, 30000);
    return () => clearInterval(interval);
  }, [state.user]);

  if (state.loading) return <OvenLoading>Validando acesso…</OvenLoading>;
  if (!state.user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(state.user.role)) return <Navigate to={ROLE_HOME[state.user.role] || '/login'} replace />;
  return ['KITCHEN','PIZZAIOLO','BAR'].includes(state.user.role) ? <StationShell user={state.user}>{children(state.user)}</StationShell> : ['MANAGER','CASHIER'].includes(state.user.role) ? <AdminShell user={state.user}>{children(state.user)}</AdminShell> : children(state.user);
}

const pageTitles={
  '/':'Pizzaria em Lorena', '/cardapio':'Cardápio', '/solucoes':'Cardápio e atendimento',
  '/atendimento-mesa':'Atendimento à mesa', '/resumo-pedido':'Seu pedido', '/conta':'Conta da mesa',
  '/privacidade':'Privacidade', '/login':'Área da equipe', '/caixa':'Caixa', '/garcom':'Garçom',
  '/cozinha':'Cozinha', '/pizzaiolos':'Pizzaiolos', '/bar':'Bebidas', '/expedicao':'Conferência',
  '/dashboard':'Painel', '/gerencia':'Gerência', '/clientes':'Clientes', '/novo-pedido':'Novo pedido',
  '/motoboy':'Entregas', '/rastreio-motoboy':'Rastreio do motoboy',
};

function PagePosition(){
  const {pathname}=useLocation();
  useLayoutEffect(()=>{
    const title=pageTitles[pathname] || (pathname.startsWith('/status/')?'Acompanhar pedido':'Página não encontrada');
    document.title=`${title} | Ki-Sabor Chiquinho`;
    window.scrollTo(0,0);
  },[pathname]);
  return null;
}

function SkipLink(){
  function skip(event){
    const visible=selector=>Array.from(document.querySelectorAll(selector)).find(element=>element.getClientRects().length);
    const target=visible('main')||visible('h1');
    if(!target)return;
    event.preventDefault();
    if(!target.hasAttribute('tabindex'))target.setAttribute('tabindex','-1');
    target.focus();
  }
  return <a className="skip-link" href="#root" onClick={skip}>Ir para o conteúdo</a>;
}

function App() {
  return (
    <Router>
      <SkipLink/>
      <PagePosition/>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/atendimento-mesa" element={<AtendimentoMesa />} />
        <Route path="/cardapio" element={<Cardapio />} />
        <Route path="/resumo-pedido" element={<ResumoPedido />} />
        <Route path="/status/:id_pedido" element={<Status />} />
        <Route path="/conta" element={<ContaMesa />} />
        <Route path="/rastreio-motoboy" element={<RastreioMotoboy />} />
        <Route path="/login" element={<Login />} />
        <Route path="/privacidade" element={<Privacidade />} />
        <Route path="/solucoes" element={<Solucoes />} />

        <Route path="/cozinha" element={
          <RotaProtegida roles={['KITCHEN']}>
            {(user) => <Cozinha user={user} />}
          </RotaProtegida>
        } />
        <Route path="/pizzaiolos" element={
          <RotaProtegida roles={['PIZZAIOLO']}>
            {(user) => <Cozinha user={user} initialStation="PIZZAIOLO" />}
          </RotaProtegida>
        } />
        <Route path="/bar" element={
          <RotaProtegida roles={['BAR']}>
            {(user) => <Cozinha user={user} initialStation="BAR" />}
          </RotaProtegida>
        } />
        <Route path="/garcom" element={
          <RotaProtegida roles={['WAITER']}>
            {(user) => <Garcom user={user} />}
          </RotaProtegida>
        } />
        <Route path="/expedicao" element={
          <RotaProtegida roles={['EXPEDITION']}>
            {(user) => <Expedicao user={user} />}
          </RotaProtegida>
        } />
        <Route path="/caixa" element={
          <RotaProtegida roles={['CASHIER']}>
            {(user) => <Caixa user={user} />}
          </RotaProtegida>
        } />
        <Route path="/dashboard" element={
          <RotaProtegida roles={['MANAGER']}>
            {(user) => <Dashboard user={user} />}
          </RotaProtegida>
        } />
        <Route path="/gerencia" element={
          <RotaProtegida roles={['MANAGER']}>
            {(user) => <Gerencia user={user} />}
          </RotaProtegida>
        } />
        <Route path="/novo-pedido" element={
          <RotaProtegida roles={['CASHIER']}>
            {() => <NovoPedido />}
          </RotaProtegida>
        } />
        <Route path="/clientes" element={
          <RotaProtegida roles={['MANAGER']}>
            {() => <Clientes />}
          </RotaProtegida>
        } />
        <Route path="/simulacao-entregas" element={<Navigate to="/gerencia?aba=motoboys" replace />} />
        <Route path="/motoboy" element={
          <RotaProtegida roles={['COURIER']}>
            {(user) => <RastreioMotoboy courierMode user={user} />}
          </RotaProtegida>
        } />
        <Route path="*" element={<main className="guest-slip"><h1>Página não encontrada</h1><Link className="house-action" to="/">Voltar ao início</Link></main>} />
      </Routes>
    </Router>
  );
}

export default App;
