import {pizzaSizeName as nomeDoTamanhoDaPizza} from '../../lib/pizzaSizes.js';
import ServiceLine,{feeFor} from '../../components/ServiceLine';
import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import {Brand as Marca,Icon as Icone,OvenLoading as CarregamentoForno} from '../../components/House';
const rotulos={CONFIRMED:'Confirmado',PRODUCTION:'Em preparo',EXPEDITION:'Em conferência',RELEASED:'Liberado',DELIVERED:'Entregue',FINALIZED:'Finalizado',CANCELLED:'Cancelado'};
const formatarReais=(c)=>(Number(c||0)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});

export default function ContaMesa() {
  const navegar = useNavigate();
  const numeroMesa = sessionStorage.getItem('ks_table_number');
  const sessaoMesa = sessionStorage.getItem('ks_table_session');
  const [conta, setConta] = useState(null);
  const [erro, setErro] = useState('');

  const [ocupado,definirOcupado]=useState(false);
  const seq=useRef(0);
  async function toggleService(incluirServico){
    if(ocupado)return;
    ++seq.current;
    definirOcupado(true);
    setErro('');
    try{
      const {data: dados}=await api.post('/public/table/service',{includeService: incluirServico,orderIds:conta.orders.map(o=>o.id)},{headers:{'X-Table-Session':sessaoMesa}});
      setConta(anterior=>({...anterior,includeService:dados.includeService}));
    }catch(e){setErro(e.message)}
    finally{definirOcupado(false)}
  }
  useEffect(() => {
    if (!numeroMesa || !sessaoMesa) { navegar('/', { replace: true }); return; }
    if(ocupado)return;
    const atualizar=async()=>{
      const id=++seq.current;
      try{
        const headers={'X-Table-Session':sessaoMesa};
        const [{data: dados},{data: participantes}]=await Promise.all([
          api.get('/public/table/account',{headers}),
          api.get('/public/table/members',{headers})
        ]);
        if(id===seq.current)setConta({...dados,members:participantes.members});
      }catch(e){if(id===seq.current)setErro(e.message)}
    };
    atualizar();
    const temporizador=setInterval(atualizar,8000);
    return ()=>{clearInterval(temporizador);++seq.current};
  }, [navegar, numeroMesa, sessaoMesa,ocupado]);

  return (
    <div className="guest-slip">
      <header><Marca/><button className="house-link" onClick={()=>navegar(-1)}><Icone name="back"/>Voltar</button></header>
      <span className="house-label">Mesa {numeroMesa}</span><h1>Conta da mesa</h1>
      {erro && <div className="house-error" role="alert">{erro}</div>}
      {!conta && !erro ? <main className="lista-pedidos-conta"><CarregamentoForno>Carregando comanda…</CarregamentoForno></main> : conta && (
        <>
          <main className="lista-pedidos-conta">
            {!!conta.members?.length&&<section className="bloco-pedido"><div className="bloco-pedido-header"><strong>Subtotais por pessoa</strong></div>{conta.members.map(m=><div className="item-conta" key={m.id}><span>{m.name} · #{m.id}</span><strong>{formatarReais(m.totalCents)}</strong></div>)}<p className="conta-pagamento-info">Cada valor soma os pedidos em aberto atribuídos à pessoa.</p></section>}
            {conta.orders.some(p=>p.memberId==null)&&<section className="bloco-pedido"><div className="bloco-pedido-header"><strong>Pedidos sem participante vinculado</strong></div>{conta.orders.filter(p=>p.memberId==null).map(p=><div className="item-conta" key={p.id}><span>#{p.id} · {p.memberName}</span><strong>{formatarReais(p.totalCents)}</strong></div>)}</section>}
            {!conta.orders.length ? <p className="conta-vazia"><Icone name="receipt"/>A mesa ainda não tem pedidos.</p> : conta.orders.map((pedido) => (
              <section key={pedido.id} className="bloco-pedido">
                <div className="bloco-pedido-header"><span>Pedido #{pedido.id}</span><span>{rotulos[pedido.status] || 'Em andamento'}</span></div>
                {pedido.items.map((item) => <div key={item.id} className="item-conta"><span>{item.quantity}× {item.flavors}{item.sizeCode?' · '+nomeDoTamanhoDaPizza(item.sizeCode):''}{item.crustName ? ` · Borda ${item.crustName}` : ''}</span><strong>{formatarReais(item.totalCents)}</strong></div>)}
              </section>
            ))}
          </main>
          {!!conta.orders.length && <div className="painel-totais">
            <ServiceLine subtotal={conta.totalCents} enabled={conta.includeService} busy={ocupado} onChange={toggleService}/>
            <div className="linha-total-conta destaque" aria-live="polite"><span>Total em aberto</span><span>{formatarReais(conta.totalCents+feeFor(conta.totalCents,conta.includeService))}</span></div><p className="conta-pagamento-info">A escolha vale para toda a mesa. O pagamento é feito no caixa.</p></div>}
        </>
      )}
      <button className="house-link" onClick={()=>navegar('/atendimento-mesa')}><Icone name="book"/>Escolher atendimento</button>
    </div>
  );
}
