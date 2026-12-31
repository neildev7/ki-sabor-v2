import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import {Brand as Marca,Icon as Icone} from '../../components/House';

import {orderContext as contextoDoPedido,saveDraft as salvarRascunho,clearDraft as limparRascunho} from '../../lib/orderChannel.js';
import IdentificacaoPedido from './IdentificacaoPedido.jsx';
import DadosDoPedidoOnline from './SiteDetails.jsx';
import './SiteCheckout.css';
const formatarReais = (centavos) => (Number(centavos || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function ResumoPedido() {
  const navegar = useNavigate();
  const {channel: canal,label: rotulo,table: mesa,valid: valido,tableNumber:numeroMesa,session:sessaoMesa,cartKey:CART_KEY,idemKey}=contextoDoPedido();
  const site=canal==='PICKUP'||canal==='DELIVERY';
  const entrega=canal==='DELIVERY',dine=canal==='DINE_IN';
  const [contato,setContact]=useState({customerName:'',customerPhone:'',customerCpf:''});
  const [pessoas,setPessoas]=useState([]);
  const [novaPessoa,setNovaPessoa]=useState('');
  const [pessoa,setPessoa]=useState('');
  const [erroPessoas,setErroPessoas]=useState('');
  const cabMesa={'X-Table-Session':sessaoMesa};
  useEffect(()=>{
    if(!mesa||!sessaoMesa)return;
    let ativo=true;
    const atualizar=()=>api.get('/public/table/members',{headers:{'X-Table-Session':sessaoMesa}}).then(({data})=>{if(ativo){setPessoas(data.members);setErroPessoas('')}}).catch(e=>{if(ativo)setErroPessoas(e.message)});
    atualizar();const timer=setInterval(atualizar,8000);return()=>{ativo=false;clearInterval(timer)};
  },[mesa,sessaoMesa]);
  const adicionarPessoa=async()=>{const nome=novaPessoa.trim();if(nome.length<2)return;try{const {data}=await api.post('/public/table/members',{name:nome},{headers:cabMesa});setPessoas(data.members);setPessoa(String(data.members.at(-1).id));setNovaPessoa('');setErroPessoas('')}catch(e){setErroPessoas(e.message)}};
  const [tokenMesa,definirTokenMesa]=useState(()=>mesa?sessionStorage.getItem('ks_dine_in_review'):null);
  const [cotacao,setQuote]=useState(null);
  const [saved,setSaved]=useState(false);
  const [blocked,setBlocked]=useState(false);
  const [carrinho, setCarrinho] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(CART_KEY) || '[]'); } catch { return []; }
  });
  // Sugestão opcional de bebida após o cliente colocar uma pizza no pedido.
  // Nunca é adicionada automaticamente: só entra no carrinho se o cliente tocar em "Adicionar".
  const [bebidas, setBebidas] = useState([]);
  const [sugestaoDescartada, setSugestaoDescartada] = useState(false);

  useEffect(() => {
    const temPizza = carrinho.some(i => i.isPizza !== false);
    const temBebida = carrinho.some(i => i.isDrink);
    if (!(temPizza && !temBebida && !sugestaoDescartada)) return;
    if (bebidas.length > 0) return;
    api.get('/public/menu').then(({data: menu}) => {
      const opcoes = (menu.products || []).filter(
        p => p.station === 'CASHIER' && /Bebida|Refrigerante|Suco/i.test(String(p.category || ''))
      );
      setBebidas(opcoes.slice(0, 4));
    }).catch(() => {});
  }, [carrinho, sugestaoDescartada]);

  function adicionarBebida(produto) {
    const item = {
      key: crypto.randomUUID(),
      id: crypto.randomUUID(),
      flavorIds: [Number(produto.id)],
      flavorNames: [produto.name],
      sliceCounts: null,
      sizeCode: '',
      sizeName: 'Unidade',
      isPizza: false,
      isDrink: true,
      quantity: 1,
      notes: '',
      crustId: null,
      crustName: null,
      crustCents: 0,
      unitEstimateCents: Number(produto.price_cents || 0),
      estimateCents: Number(produto.price_cents || 0),
      serviceTiming: 'WITH_PIZZA',
    };
    setCarrinho([...carrinho, item]);
    setSugestaoDescartada(true);
    setBebidas([]);
  }

  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (!valido) navegar('/', { replace: true });
  }, [navegar,valido]);

  useEffect(() => { sessionStorage.setItem(CART_KEY, JSON.stringify(carrinho)); }, [carrinho,CART_KEY]);

  const itemCount=carrinho.reduce((contagem,item)=>contagem+Number(item.quantity),0);
  const total = useMemo(() => carrinho.reduce((soma, item) => soma + Number(item.unitEstimateCents) * Number(item.quantity), 0), [carrinho]);

  // Taxa de serviço opcional de 10% sobre o consumo (cobrada apenas na quitação, no caixa).
  // Exibida aqui para o cliente comparar antes de fechar a conta.
  const taxaServico=Math.round(total/10);
  const totalComTaxa=total+taxaServico+Number(cotacao?.feeCents||0);
  const grand=total+Number(cotacao?.feeCents||0);
  function edited(){
    sessionStorage.removeItem(idemKey);
    setErro('');
    setSaved(false);
  }
  async function enviarPedidoParaCozinha(e) {
    e.preventDefault();
    if(!valido||blocked||enviando||!carrinho.length||(dine&&saved))return;
    if(dine){
      setEnviando(true);
      setErro('');
      try{
        const {data: dados}=await api.post('/public/dine-in/contact',contato);
        try{await salvarRascunho(carrinho,dados.dineContactToken);setSaved(true)}
        catch{setErro('O navegador não permitiu guardar os itens. Tente habilitar o armazenamento local e salve novamente.')}
      }catch(e){setErro(e.message)}
      finally{setEnviando(false)}
      return;
    }
    if(entrega&&(!cotacao||cotacao.until<=Date.now())){
      setQuote(null);
      return setErro('Calcule o frete antes de enviar.');
    }
    setErro('');
    setEnviando(true);
    const chaveIdempotencia = sessionStorage.getItem(idemKey) || crypto.randomUUID();
    sessionStorage.setItem(idemKey, chaveIdempotencia);
    try {
      const itens = carrinho.map((item) => ({
        flavorIds: item.flavorIds,
        sliceCounts: item.sliceCounts || null,
        sizeCode: item.sizeCode,
        quantity: Number(item.quantity),
        notes: item.notes || '',
        crustId: item.crustId || null,
        serviceTiming: item.serviceTiming === 'NOW' ? 'NOW' : 'WITH_PIZZA',
      }));
      const cabecalhos={'Idempotency-Key':chaveIdempotencia};
      let token=tokenMesa;
      if(mesa&&token===''){
        const {data: dados}=await api.post('/public/dine-in/contact',contato);
        token=dados.dineContactToken;
        sessionStorage.setItem('ks_dine_in_review',token);
        definirTokenMesa(token);
      }
      if(mesa&&!pessoa){setErro('Escolha seu nome para separar este pedido na conta.');return;}
      const dadosPedido={items: itens,expectedTotalCents:grand,...(site?contato:{}),...(mesa?{tableMemberId:Number(pessoa)}:{})};
      if(mesa&&token)dadosPedido.dineContactToken=token;
      const {data: dados}=mesa
        ?await api.post('/public/orders',dadosPedido,{headers:{...cabecalhos,'X-Table-Session':sessaoMesa}})
        :entrega
          ?await api.post('/public/orders/delivery',dadosPedido,{headers:{...cabecalhos,'X-Delivery-Quote':cotacao.quoteToken}})
          :await api.post('/public/orders/pickup',dadosPedido,{headers: cabecalhos});
      sessionStorage.setItem('ks_last_channel',canal);
      if(mesa){
        sessionStorage.setItem('ks_last_table',String(numeroMesa));
        sessionStorage.removeItem('ks_dine_in_review');
      }
      else sessionStorage.removeItem('ks_last_table');
      sessionStorage.setItem('ks_tracking', dados.trackingToken);
      sessionStorage.setItem('ks_last_order', String(dados.orderId));
      sessionStorage.removeItem(idemKey);
      sessionStorage.removeItem(CART_KEY);
      setCarrinho([]);
      navegar(`/status/${dados.orderId}`, { replace: true });
    } catch (e) {
      if(['INVALID_QUOTE','QUOTE_USED'].includes(e.code))setQuote(null);
      if(e.code==='DINE_CONTACT_EXPIRED'&&mesa){
        sessionStorage.setItem('ks_dine_in_review','');
        sessionStorage.removeItem(idemKey);
        definirTokenMesa('');
      }
      setErro(e.message);
    } finally {
      setEnviando(false);
    }
  }

  const [removed,setRemoved]=useState('');
  function removerItem(item) {
    if(dine)limparRascunho();
    edited();
    setCarrinho(itens => itens.filter(linha => linha.id !== item.id));
    setRemoved(item.flavorNames.join(' / ')+' saiu do pedido.');
  }

  return (
    <div className={'guest-slip guest-review'+(mesa?'':' site-checkout')}>
      <header><Marca/>
        <button className="house-link" onClick={() => navegar('/cardapio?modo=celular')} disabled={enviando} aria-label="Voltar ao cardápio"><Icone name="back"/>Cardápio</button>
      </header><span className="house-label">{rotulo}</span><h1>Seu pedido</h1>

      <span className="visually-hidden" role="status">{removed}</span>

      <form className="review-form" onSubmit={enviarPedidoParaCozinha}>
      <main className="lista-carrinho">
        {!carrinho.length ? (
          <div className="carrinho-vazio">
            <h2>Nenhum item no pedido</h2>
            <p>Volte ao cardápio e escolha o que deseja pedir.</p>
            <button type="button" className="house-action" onClick={() => navegar('/cardapio?modo=celular')}>Ver cardápio</button>
          </div>
        ) : carrinho.map((item) => (
          <article key={item.id} className="item-carrinho">
            <div className="item-topo">
              <h3 className="item-nome"><span>{item.quantity}×</span> {item.flavorNames.join(' / ')}</h3>
              <span className="guest-price">{formatarReais(item.unitEstimateCents * item.quantity)}</span>
            </div>
            {item.isPizza!==false&&<p className="item-detalhes">{item.sizeName}{item.sliceCounts?.length===1?' · '+item.sliceCounts[0]+' fatias':''}{item.crustName?' · Borda de '+item.crustName:''}</p>}
            {item.sliceCounts?.length > 1 && <ul className="guest-slices">{item.flavorNames.map((f,i)=><li key={i}>{item.sliceCounts[i]} {item.sliceCounts[i]===1?'fatia':'fatias'} de {f}</li>)}</ul>}
            {item.notes&&<p className="item-detalhes">{item.notes}</p>}
            <div className="review-options">
             {item.isDrink&&<strong className="guest-timing"><Icone name="clock"/>{item.serviceTiming === 'NOW' ? 'Levar agora' : 'Junto com a pizza'}</strong>}
             <button type="button" className="house-link" aria-label={'Remover '+item.flavorNames.join(' / ')} disabled={enviando} onClick={() => removerItem(item)}>Remover</button>
            </div>
          </article>
        ))}
        {!!carrinho.length && carrinho.some(i => i.isPizza !== false) && !carrinho.some(i => i.isDrink) && !sugestaoDescartada && bebidas.length > 0 && (
          <section className="site-details sugestao-bebida">
            <h2>Que tal uma bebida?</h2>
            <p>Sugestão para acompanhar sua pizza. Nada é adicionado automaticamente — escolha apenas se quiser.</p>
            <div className="bebida-opcoes">
              {bebidas.map(b => (
                <button key={b.id} type="button" className="house-action" onClick={() => adicionarBebida(b)} disabled={enviando}>
                  {b.name} · {formatarReais(b.price_cents)}
                </button>
              ))}
              <button type="button" className="house-link" onClick={() => setSugestaoDescartada(true)}>Não, obrigado</button>
            </div>
          </section>
        )}
        {!!carrinho.length&&mesa&&<section className="site-details"><h2>Pedir por pessoa</h2><p>Os nomes e valores são compartilhados com os celulares da mesa.</p><div className="member-add"><label htmlFor="nome-pessoa">Nome da pessoa</label><div><input id="nome-pessoa" value={novaPessoa} maxLength={60} onChange={e=>setNovaPessoa(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();adicionarPessoa()}}}/><button type="button" className="house-link" onClick={adicionarPessoa}>Adicionar</button></div></div>{erroPessoas&&<p role="alert">{erroPessoas}</p>}{pessoas.length>0&&<label>Quem está fazendo este pedido<select value={pessoa} onChange={e=>setPessoa(e.target.value)} required><option value="">Escolha uma pessoa</option>{pessoas.map(m=><option key={m.id} value={String(m.id)}>{m.name} · {formatarReais(m.totalCents)} · #{m.id}</option>)}</select></label>}</section>}
        {!!carrinho.length&&(site||dine||(mesa&&tokenMesa===''))&&<IdentificacaoPedido contato={contato} aoAlterar={dados=>{edited();setContact(dados)}} ocupado={enviando||saved}/>}
        {!!carrinho.length&&site&&<DadosDoPedidoOnline delivery={entrega} onEdit={edited} busy={enviando} quote={cotacao} setQuote={setQuote} setBlocked={setBlocked}/>}
        {!!carrinho.length&&dine&&<section className="site-details">
          <h2>Confirme na pizzaria</h2>
          <p>Guarde os itens neste navegador por 30 minutos. Ao chegar, leia o QR da mesa e peça a liberação ao garçom. Depois, revise e envie o pedido.</p>
          <p>Esta seleção não reserva mesa nem inicia o preparo.</p>
          {saved&&<strong role="status">Itens guardados. Abra o QR neste mesmo navegador.</strong>}
        </section>}
      </main>

      {!!carrinho.length && (
        <footer className="rodape-finalizar">
          {cotacao&&<div className="linha-total"><span>Frete</span><span>{formatarReais(cotacao.feeCents)}</span></div>}
          {erro&&<div className="house-error" role="alert">{erro}</div>}
          <div className="linha-total"><span>Consumo (sem taxa de serviço)</span><span className="valor-total">{formatarReais(total)}</span></div>
          <div className="linha-total"><span>Com taxa de serviço opcional (10%)</span><span className="valor-total">{formatarReais(totalComTaxa)}</span></div>
          <small className="resumo-preco-info">{itemCount===1?'1 item':itemCount+' itens'} · A taxa de serviço é confirmada no caixa ao pagar a conta.</small>
          <div className="review-actions">
          <button type="button" className="house-link review-more" disabled={enviando} onClick={()=>navegar('/cardapio?modo=celular')}><Icone name="plus"/>Mais itens</button>
          <button type="submit" className="house-action resumo-confirmar" disabled={enviando||blocked||(entrega&&!cotacao)||(dine&&saved)}>
            {enviando?(dine?'Guardando…':'Enviando…'):dine?(saved?'Itens guardados':'Guardar seleção'):mesa?'Confirmar · Mesa '+numeroMesa:entrega?'Pedir delivery':'Pedir retirada'}
          </button>
          </div>
        </footer>
      )}
      </form>
    </div>
  );
}
