import { lazy, Suspense, useEffect, useLayoutEffect, useState } from 'react';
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
import ContaMesa from './pages/ContaMesa';
import Solucoes from './pages/Solucoes';
import Privacidade from './pages/Privacidade';
import PainelTecnico from './pages/PainelTecnico';

const Cozinha=lazy(()=>import('./pages/Cozinha'));
const Caixa=lazy(()=>import('./pages/Caixa'));
const Entrar=lazy(()=>import('./pages/Login'));
const PainelDeIndicadores=lazy(()=>import('./pages/Dashboard'));
const Gerencia=lazy(()=>import('./pages/Gerencia'));
const Clientes=lazy(()=>import('./pages/Clientes'));
const NovoPedido=lazy(()=>import('./pages/NovoPedido'));
const RastreioMotoboy=lazy(()=>import('./pages/RastreioMotoboy'));
const Garcom=lazy(()=>import('./pages/Garcom'));
const Expedicao=lazy(()=>import('./pages/Expedicao'));

const ROLE_HOME = {
  MANAGER: '/dashboard',
  CASHIER: '/caixa',
  KITCHEN: '/cozinha',
  PIZZAIOLO: '/pizzaiolos',
  EXPEDITION: '/expedicao',
  WAITER: '/garcom',
  COURIER: '/motoboy',
};

const DEVICE_TYPE = {
  MANAGER: 'PDV',
  CASHIER: 'PDV',
  KITCHEN: 'KITCHEN',
  PIZZAIOLO: 'PIZZAIOLO',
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
  return ['KITCHEN','PIZZAIOLO'].includes(estado.user.role) ? <EstruturaDaEstacao user={estado.user}>{filhos(estado.user)}</EstruturaDaEstacao> : ['MANAGER','CASHIER'].includes(estado.user.role) ? <EstruturaAdministrativa user={estado.user}>{filhos(estado.user)}</EstruturaAdministrativa> : filhos(estado.user);
}

const pageTitles={
  '/':'Pizzaria em Lorena', '/cardapio':'Cardápio', '/solucoes':'Cardápio e atendimento',
  '/atendimento-mesa':'Atendimento à mesa', '/resumo-pedido':'Seu pedido', '/conta':'Conta da mesa',
  '/privacidade':'Privacidade', '/login':'Área da equipe', '/caixa':'Caixa', '/garcom':'Garçom',
  '/cozinha':'Cozinha', '/pizzaiolos':'Pizzaiolos', '/expedicao':'Expedição',
  '/dashboard':'Painel', '/gerencia':'Gerência', '/tecnico':'Painel técnico', '/clientes':'Clientes', '/novo-pedido':'Novo pedido',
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
      <Suspense fallback={<CarregamentoForno>Abrindo a tela…</CarregamentoForno>}><Routes>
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
        <Route path="/tecnico" element={
          <RotaProtegida roles={['MANAGER']}>
            {() => <PainelTecnico />}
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
      </Routes></Suspense>
    </Router>
  );
}

export default App;
