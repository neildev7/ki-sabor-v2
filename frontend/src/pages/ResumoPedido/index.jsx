import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import {Brand,Icon} from '../../components/House';

import {orderContext,saveDraft,clearDraft} from '../../lib/orderChannel.js';
import SiteDetails from './SiteDetails.jsx';
import './SiteCheckout.css';
const money = (cents) => (Number(cents || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function ResumoPedido() {
  const navigate = useNavigate();
  const {channel,label,table,valid,tableNumber:numeroMesa,session:tableSession,cartKey:CART_KEY,idemKey}=orderContext();
  const site=channel==='PICKUP'||channel==='DELIVERY';
  const delivery=channel==='DELIVERY',dine=channel==='DINE_IN';
  const [contact,setContact]=useState({customerName:'',customerPhone:''});
  const [quote,setQuote]=useState(null);
  const [saved,setSaved]=useState(false);
  const [blocked,setBlocked]=useState(false);
  const [carrinho, setCarrinho] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(CART_KEY) || '[]'); } catch { return []; }
  });
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (!valid) navigate('/', { replace: true });
  }, [navigate,valid]);

  useEffect(() => { sessionStorage.setItem(CART_KEY, JSON.stringify(carrinho)); }, [carrinho,CART_KEY]);

  const itemCount=carrinho.reduce((count,item)=>count+Number(item.quantity),0);
  const total = useMemo(() => carrinho.reduce((sum, item) => sum + Number(item.unitEstimateCents) * Number(item.quantity), 0), [carrinho]);

  const grand=total+Number(quote?.feeCents||0);
  function edited(){
    sessionStorage.removeItem(idemKey);
    setErro('');
    setSaved(false);
  }
  async function enviarPedidoParaCozinha(e) {
    e.preventDefault();
    if(!valid||blocked)return;
    if(dine){
      setEnviando(true);
      try{await saveDraft(carrinho);setSaved(true);setErro('')}
      catch{setErro('O navegador não permitiu guardar os itens. Tente habilitar o armazenamento local e salve novamente.')}
      finally{setEnviando(false)}
      return;
    }
    if(site&&(!contact.customerName.trim()||!/^\d{10,13}$/.test(contact.customerPhone.replace(/\D/g,''))))return setErro('Informe seu nome e o telefone com DDD.');
    if(delivery&&(!quote||quote.until<=Date.now())){
      setQuote(null);
      return setErro('Calcule o frete antes de enviar.');
    }
    if (!carrinho.length || enviando) return;
    setErro('');
    setEnviando(true);
    const idempotencyKey = sessionStorage.getItem(idemKey) || crypto.randomUUID();
    sessionStorage.setItem(idemKey, idempotencyKey);
    try {
      const items = carrinho.map((item) => ({
        flavorIds: item.flavorIds,
        sliceCounts: item.sliceCounts || null,
        sizeCode: item.sizeCode,
        quantity: Number(item.quantity),
        notes: item.notes || '',
        crustId: item.crustId || null,
        serviceTiming: item.serviceTiming === 'NOW' ? 'NOW' : 'WITH_PIZZA',
      }));
      const headers={'Idempotency-Key':idempotencyKey};
      const payload={items,expectedTotalCents:grand,...(site?contact:{})};
      const {data}=table
        ?await api.post('/public/orders',payload,{headers:{...headers,'X-Table-Session':tableSession}})
        :delivery
          ?await api.post('/public/orders/delivery',payload,{headers:{...headers,'X-Delivery-Quote':quote.quoteToken}})
          :await api.post('/public/orders/pickup',payload,{headers});
      sessionStorage.setItem('ks_last_channel',channel);
      if(table)sessionStorage.setItem('ks_last_table',String(numeroMesa));
      else sessionStorage.removeItem('ks_last_table');
      sessionStorage.setItem('ks_tracking', data.trackingToken);
      sessionStorage.setItem('ks_last_order', String(data.orderId));
      sessionStorage.removeItem(idemKey);
      sessionStorage.removeItem(CART_KEY);
      setCarrinho([]);
      navigate(`/status/${data.orderId}`, { replace: true });
    } catch (e) {
      if(['INVALID_QUOTE','QUOTE_USED'].includes(e.code))setQuote(null);
      setErro(e.message);
    } finally {
      setEnviando(false);
    }
  }

  const [removed,setRemoved]=useState('');
  function removerItem(item) {
    if(dine)clearDraft();
    edited();
    setCarrinho(items => items.filter(row => row.id !== item.id));
    setRemoved(item.flavorNames.join(' / ')+' saiu do pedido.');
  }

  return (
    <div className={'guest-slip guest-review'+(table?'':' site-checkout')}>
      <header><Brand/>
        <button className="house-link" onClick={() => navigate('/cardapio?modo=celular')} disabled={enviando} aria-label="Voltar ao cardápio"><Icon name="back"/>Cardápio</button>
      </header><span className="house-label">{label}</span><h1>Seu pedido</h1>

      <span className="visually-hidden" role="status">{removed}</span>


      <main className="lista-carrinho">
        {!carrinho.length ? (
          <div className="carrinho-vazio">
            <h2>Nenhum item no pedido</h2>
            <p>Volte ao cardápio e escolha o que deseja pedir.</p>
            <button className="house-action" onClick={() => navigate('/cardapio?modo=celular')}>Ver cardápio</button>
          </div>
        ) : carrinho.map((item) => (
          <article key={item.id} className="item-carrinho">
            <div className="item-topo">
              <h3 className="item-nome"><span>{item.quantity}×</span> {item.flavorNames.join(' / ')}</h3>
              <span className="guest-price">{money(item.unitEstimateCents * item.quantity)}</span>
            </div>
            {item.isPizza!==false&&<p className="item-detalhes">{item.sizeName}{item.sliceCounts?.length===1?' · '+item.sliceCounts[0]+' fatias':''}{item.crustName?' · Borda de '+item.crustName:''}</p>}
            {item.sliceCounts?.length > 1 && <ul className="guest-slices">{item.flavorNames.map((f,i)=><li key={i}>{item.sliceCounts[i]} {item.sliceCounts[i]===1?'fatia':'fatias'} de {f}</li>)}</ul>}
            {item.notes&&<p className="item-detalhes">{item.notes}</p>}
            <div className="review-options">
             {item.isDrink&&<strong className="guest-timing"><Icon name="clock"/>{item.serviceTiming === 'NOW' ? 'Levar agora' : 'Junto com a pizza'}</strong>}
             <button className="house-link" aria-label={'Remover '+item.flavorNames.join(' / ')} disabled={enviando} onClick={() => removerItem(item)}>Remover</button>
            </div>
          </article>
        ))}
        {!!carrinho.length&&site&&<SiteDetails delivery={delivery} contact={contact} onContact={data=>{edited();setContact(data)}} onEdit={edited} busy={enviando} quote={quote} setQuote={setQuote} setBlocked={setBlocked}/>}
        {!!carrinho.length&&dine&&<section className="site-details">
          <h2>Confirme na pizzaria</h2>
          <p>Guarde os itens neste navegador por 30 minutos. Ao chegar, leia o QR da mesa e peça a liberação ao garçom. Depois, revise e envie o pedido.</p>
          <p>Esta seleção não reserva mesa nem inicia o preparo.</p>
          {saved&&<strong role="status">Itens guardados. Abra o QR neste mesmo navegador.</strong>}
        </section>}
      </main>

      {!!carrinho.length && (
        <footer className="rodape-finalizar">
          {quote&&<div className="linha-total"><span>Frete</span><span>{money(quote.feeCents)}</span></div>}
          {erro&&<div className="house-error" role="alert">{erro}</div>}
          <div className="linha-total"><span>{delivery&&!quote?'Subtotal':'Total estimado'}</span><span className="valor-total">{money(grand)}</span></div>
          <small className="resumo-preco-info">{itemCount===1?'1 item':itemCount+' itens'} · Confira antes de enviar.</small>
          <div className="review-actions">
          <button type="button" className="house-link review-more" disabled={enviando} onClick={()=>navigate('/cardapio?modo=celular')}><Icon name="plus"/>Mais itens</button>
          <button type="button" className="house-action resumo-confirmar" onClick={enviarPedidoParaCozinha} disabled={enviando||blocked||(delivery&&!quote)||(dine&&saved)}>
            {enviando?(dine?'Guardando…':'Enviando…'):dine?(saved?'Itens guardados':'Guardar seleção'):table?'Confirmar · Mesa '+numeroMesa:delivery?'Pedir delivery':'Pedir retirada'}
          </button>
          </div>
        </footer>
      )}
    </div>
  );
}
