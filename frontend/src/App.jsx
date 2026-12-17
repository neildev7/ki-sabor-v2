import { useEffect, useLayoutEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Link, useNavigate, useLocation } from 'react-router-dom';
import api from './services/api';
import {OvenLoading as CarregamentoForno} from './components/House';
import EstruturaAdministrativa from './components/AdminShell';
import EstruturaDaEstacao from './components/StationShell';
import './professional.css';
import Inicio from './pages/Home';
import AtendimentoMesa from './pages/AtendimentoMesa';
import Cardapio from './pages/Cardapio';
import ResumoPedido from './pages/ResumoPedido';
import Situacao from './pages/Status';
import Cozinha from './pages/Cozinha';
import ContaMesa from './pages/ContaMesa';
import Caixa from './pages/Caixa';
import Entrar from './pages/Login';
import PainelDeIndicadores from './pages/Dashboard';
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

function RotaProtegida({ children: filhos, roles: papeis }) {
  const [estado, definirEstado] = useState({ loading: true, user: null });

  useEffect(() => {
    let ativo = true;
    api.get('/auth/session')
      .then(({ data: dados }) => ativo && definirEstado({ loading: false, user: dados.user }))
      .catch(() => ativo && definirEstado({ loading: false, user: null }));
    return () => { ativo = false; };
  }, []);

  useEffect(() => {
    if (!estado.user) return undefined;
    const tipo = DEVICE_TYPE[estado.user.role];
    if (!tipo) return undefined;
    let deviceId = sessionStorage.getItem('ks_device_id');
    if (!deviceId) {
      deviceId = crypto.randomUUID();
      sessionStorage.setItem('ks_device_id', deviceId);
    }
    const beat = () => api.post('/staff/operations/heartbeat', { deviceType: tipo, deviceId }).catch(() => {});
    beat();
    const interval = setInterval(beat, 30000);
    return () => clearInterval(interval);
  }, [estado.user]);

  if (estado.loading) return <CarregamentoForno>Validando acesso…</CarregamentoForno>;
  if (!estado.user) return <Navigate to="/login" replace />;
  if (papeis && !papeis.includes(estado.user.role)) return <Navigate to={ROLE_HOME[estado.user.role] || '/login'} replace />;
  return ['KITCHEN','PIZZAIOLO','BAR'].includes(estado.user.role) ? <EstruturaDaEstacao user={estado.user}>{filhos(estado.user)}</EstruturaDaEstacao> : ['MANAGER','CASHIER'].includes(estado.user.role) ? <EstruturaAdministrativa user={estado.user}>{filhos(estado.user)}</EstruturaAdministrativa> : filhos(estado.user);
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
    const titulo=pageTitles[pathname] || (pathname.startsWith('/status/')?'Acompanhar pedido':'Página não encontrada');
    document.title=`${titulo} | Ki-Sabor Chiquinho`;
    window.scrollTo(0,0);
  },[pathname]);
  return null;
}

function SkipLink(){
  function skip(evento){
    const visivel=selector=>Array.from(document.querySelectorAll(selector)).find(element=>element.getClientRects().length);
    const alvo=visivel('main')||visivel('h1');
    if(!alvo)return;
    evento.preventDefault();
    if(!alvo.hasAttribute('tabindex'))alvo.setAttribute('tabindex','-1');
    alvo.focus();
  }
  return <a className="skip-link" href="#root" onClick={skip}>Ir para o conteúdo</a>;
}

function App() {
  return (
    <Router>
      <SkipLink/>
      <PagePosition/>
      <Routes>
        <Route path="/" element={<Inicio />} />
        <Route path="/atendimento-mesa" element={<AtendimentoMesa />} />
        <Route path="/cardapio" element={<Cardapio />} />
        <Route path="/resumo-pedido" element={<ResumoPedido />} />
        <Route path="/status/:id_pedido" element={<Situacao />} />
        <Route path="/conta" element={<ContaMesa />} />
        <Route path="/rastreio-motoboy" element={<RastreioMotoboy />} />
        <Route path="/login" element={<Entrar />} />
        <Route path="/privacidade" element={<Privacidade />} />
        <Route path="/solucoes" element={<Solucoes />} />

        <Route path="/cozinha" element={
          <RotaProtegida roles={['KITCHEN']}>
            {(usuario) => <Cozinha user={usuario} />}
          </RotaProtegida>
        } />
        <Route path="/pizzaiolos" element={
          <RotaProtegida roles={['PIZZAIOLO']}>
            {(usuario) => <Cozinha user={usuario} initialStation="PIZZAIOLO" />}
          </RotaProtegida>
        } />
        <Route path="/bar" element={
          <RotaProtegida roles={['BAR']}>
            {(usuario) => <Cozinha user={usuario} initialStation="BAR" />}
          </RotaProtegida>
        } />
        <Route path="/garcom" element={
          <RotaProtegida roles={['WAITER']}>
            {(usuario) => <Garcom user={usuario} />}
          </RotaProtegida>
        } />
        <Route path="/expedicao" element={
          <RotaProtegida roles={['EXPEDITION']}>
            {(usuario) => <Expedicao user={usuario} />}
          </RotaProtegida>
        } />
        <Route path="/caixa" element={
          <RotaProtegida roles={['CASHIER']}>
            {(usuario) => <Caixa user={usuario} />}
          </RotaProtegida>
        } />
        <Route path="/dashboard" element={
          <RotaProtegida roles={['MANAGER']}>
            {(usuario) => <PainelDeIndicadores user={usuario} />}
          </RotaProtegida>
        } />
        <Route path="/gerencia" element={
          <RotaProtegida roles={['MANAGER']}>
            {(usuario) => <Gerencia user={usuario} />}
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
            {(usuario) => <RastreioMotoboy courierMode user={usuario} />}
          </RotaProtegida>
        } />
        <Route path="*" element={<main className="guest-slip"><h1>Página não encontrada</h1><Link className="house-action" to="/">Voltar ao início</Link></main>} />
      </Routes>
    </Router>
  );
}

export default App;
