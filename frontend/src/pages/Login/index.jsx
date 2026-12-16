import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import {Front,Icon} from '../../components/House';

const HOME_BY_ROLE = {
  MANAGER: '/dashboard', CASHIER: '/caixa', KITCHEN: '/cozinha', PIZZAIOLO: '/pizzaiolos', BAR: '/bar', EXPEDITION: '/expedicao', WAITER: '/garcom', COURIER: '/motoboy',
};

export default function Login() {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [pin, setPin] = useState('');
  const [showPin,setShowPin]=useState(false);
  const [erro, setErro] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/auth/session').then(({ data }) => navigate(HOME_BY_ROLE[data.user.role] || '/dashboard', { replace: true })).catch(() => {});
  }, [navigate]);

  async function handleLogin(e) {
    e.preventDefault();
    setBusy(true); setErro('');
    try {
      const { data } = await api.post('/auth/login', { code, pin });
      navigate(HOME_BY_ROLE[data.user.role] || '/dashboard', { replace: true });
    } catch (e) {
      setErro(e.message);
      setPin('');
    } finally { setBusy(false); }
  }

  return (
    <Front view="equipe" footer={<>
      <button className="house-link" onClick={()=>navigate('/')}><Icon name="back"/>Voltar ao salão</button>
      <button className="house-link" onClick={()=>navigate('/solucoes')}>Ver cardápio</button>
    </>}>
        <h1>Área da equipe</h1>
        {erro && <div className="house-error" role="alert">{erro}</div>}
        <form className="house-form" onSubmit={handleLogin}>
          <label className="login-label">Código de funcionário
            <input className="login-code-input" autoComplete="username" value={code} onChange={(e) => setCode(e.target.value.toLowerCase())} autoCapitalize="none" spellCheck="false" required />
          </label>
          <label className="login-label" htmlFor="login-pin">PIN</label>
          <div className="pin-secret">
            <input id="login-pin" type={showPin?'text':'password'} className="pin-input pin-input-wide" inputMode="numeric" autoComplete="current-password" maxLength="12" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} minLength="6" required />
            <button type="button" aria-label={showPin?'Ocultar PIN':'Mostrar PIN'} aria-pressed={showPin} onClick={()=>setShowPin(v=>!v)}><Icon name={showPin?'hidden':'eye'}/></button>
          </div>
          <button type="submit" className="house-action" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
        </form>
    </Front>
  );
}
