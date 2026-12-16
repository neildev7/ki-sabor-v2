import {pizzaSizeName} from '../../lib/pizzaSizes.js';
import ServiceLine,{feeFor} from '../../components/ServiceLine';
import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import {Brand,Icon,OvenLoading} from '../../components/House';
const labels={CONFIRMED:'Confirmado',PRODUCTION:'Em preparo',EXPEDITION:'Em conferência',RELEASED:'Liberado',DELIVERED:'Entregue',FINALIZED:'Finalizado',CANCELLED:'Cancelado'};
const money=(c)=>(Number(c||0)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});

export default function ContaMesa() {
  const navigate = useNavigate();
  const numeroMesa = sessionStorage.getItem('ks_table_number');
  const tableSession = sessionStorage.getItem('ks_table_session');
  const [conta, setConta] = useState(null);
  const [erro, setErro] = useState('');

  const [busy,setBusy]=useState(false);
  const seq=useRef(0);
  async function toggleService(includeService){
    if(busy)return;
    ++seq.current;
    setBusy(true);
    setErro('');
    try{
      const {data}=await api.post('/public/table/service',{includeService,orderIds:conta.orders.map(o=>o.id)},{headers:{'X-Table-Session':tableSession}});
      setConta(old=>({...old,includeService:data.includeService}));
    }catch(e){setErro(e.message)}
    finally{setBusy(false)}
  }
  useEffect(() => {
    if (!numeroMesa || !tableSession) { navigate('/', { replace: true }); return; }
    if(busy)return;
    const refresh=async()=>{
      const id=++seq.current;
      try{
        const {data}=await api.get('/public/table/account',{headers:{'X-Table-Session':tableSession}});
        if(id===seq.current)setConta(data);
      }catch(e){if(id===seq.current)setErro(e.message)}
    };
    refresh();
    const timer=setInterval(refresh,8000);
    return ()=>{clearInterval(timer);++seq.current};
  }, [navigate, numeroMesa, tableSession,busy]);

  return (
    <div className="guest-slip">
      <header><Brand/><button className="house-link" onClick={()=>navigate(-1)}><Icon name="back"/>Voltar</button></header>
      <span className="house-label">Mesa {numeroMesa}</span><h1>Conta da mesa</h1>
      {erro && <div className="house-error" role="alert">{erro}</div>}
      {!conta && !erro ? <main className="lista-pedidos-conta"><OvenLoading>Carregando comanda…</OvenLoading></main> : conta && (
        <>
          <main className="lista-pedidos-conta">
            {!conta.orders.length ? <p className="conta-vazia"><Icon name="receipt"/>A mesa ainda não tem pedidos.</p> : conta.orders.map((pedido) => (
              <section key={pedido.id} className="bloco-pedido">
                <div className="bloco-pedido-header"><span>Pedido #{pedido.id}</span><span>{labels[pedido.status] || 'Em andamento'}</span></div>
                {pedido.items.map((item) => <div key={item.id} className="item-conta"><span>{item.quantity}× {item.flavors}{item.sizeCode?' · '+pizzaSizeName(item.sizeCode):''}{item.crustName ? ` · Borda ${item.crustName}` : ''}</span><strong>{money(item.totalCents)}</strong></div>)}
              </section>
            ))}
          </main>
          {!!conta.orders.length && <div className="painel-totais">
            <ServiceLine subtotal={conta.totalCents} enabled={conta.includeService} busy={busy} onChange={toggleService}/>
            <div className="linha-total-conta destaque" aria-live="polite"><span>Total em aberto</span><span>{money(conta.totalCents+feeFor(conta.totalCents,conta.includeService))}</span></div><p className="conta-pagamento-info">A escolha vale para toda a mesa. O pagamento é feito no caixa.</p></div>}
        </>
      )}
      <button className="house-link" onClick={()=>navigate('/atendimento-mesa')}><Icon name="book"/>Escolher atendimento</button>
    </div>
  );
}
