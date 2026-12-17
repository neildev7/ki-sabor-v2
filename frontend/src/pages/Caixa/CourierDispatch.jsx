import {useEffect,useCallback,useRef,useState} from 'react';
import api from '../../services/api';

const headers={'X-KS-Register':'FRONT'};
const method={CASH:'Dinheiro',PIX:'Pix',CARD:'Cartão',OTHER:'Outro'};
const money=c=>(Number(c)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const region=a=>[a?.city,a?.neighborhood].map(value=>String(value||'').trim()).filter(Boolean).join(' / ').normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/\s+/g,' ').toLowerCase();

export default function CourierDispatch({shift,onCount,reload}){
  const [{waiting,active,people,due},update]=useState({waiting:[],active:[],people:[],due:[]});
  const [chosen,choose]=useState([]),[rider,setRider]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const sequence=useRef(0);
  const load=useCallback(async()=>{
    const request=++sequence.current;
    try{
      const [w,a,p,d]=await Promise.all([
        api.get('/staff/delivery/ready',{headers}),api.get('/staff/delivery/active',{headers}),
        api.get('/staff/delivery/couriers',{headers}),api.get('/staff/delivery/settlements',{headers})
      ]);
      if(request!==sequence.current)return;
      const waiting=w.data.deliveries,active=a.data.deliveries,due=d.data.settlements;
      update({waiting,active,due,people:p.data.couriers.filter(u=>!active.some(o=>o.courierId===u.id))});
      choose(ids=>ids.filter(id=>waiting.some(o=>o.deliveryId===id)));
      onCount(waiting.length+due.length);
    }catch(e){setError(e.message)}
  },[onCount]);
  useEffect(()=>{load();const id=setInterval(load,10000);return()=>clearInterval(id)},[load]);
  const first=waiting.find(o=>o.deliveryId===chosen[0]);
  async function send(item){
    if(busy)return;
    if(item&&(!shift||!window.confirm('Confirmar recebimento de '+money(item.received_cents)+' de '+item.courier_name+' no caixa da frente?')))return;
    setBusy(true);setError('');setNotice('');
    try{
      if(item){
        await api.post(`/staff/delivery/${item.delivery_id}/settle`,{},{
          headers:{...headers,'X-KS-Shift':String(shift),'Idempotency-Key':crypto.randomUUID()}
        });
        setNotice('Acerto do pedido #'+item.order_id+' registrado.');await reload();
      }else{
        await api.post('/staff/delivery/batch',{deliveryIds:chosen,courierUserId:Number(rider)},{headers});
        setNotice('Rota enviada ao motoboy.');choose([]);setRider('');
      }
    }catch(e){setError(e.message)}
    finally{await load();setBusy(false)}
  }
  return <div className="pos-dispatch">
    {error&&<p role="alert" className="house-error">{error} <button onClick={()=>{setError('');load()}}>Atualizar</button></p>}
    {notice&&<p role="status">{notice}</p>}
    <section className="pos-card"><h2>Montar rota <span>{waiting.length}</span></h2>
      <p>Escolha até 3 pedidos da mesma cidade e bairro na ordem de entrega.</p>
      {!waiting.length&&<div className="pos-quiet">Os pedidos aparecem aqui após a conferência.</div>}
      {waiting.map(o=>{
        const n=chosen.indexOf(o.deliveryId);
        return <button className="pos-line" key={o.deliveryId} aria-pressed={n>=0}
          disabled={busy||(n<0&&(chosen.length>=3||(first&&region(first.address)!==region(o.address))))}
          onClick={()=>choose(n>=0?chosen.filter(id=>id!==o.deliveryId):[...chosen,o.deliveryId])}>
          <strong>{n>=0?n+1:'+'}</strong><span>#{o.orderId} · {o.entrySource==='WHATSAPP'?'WhatsApp · ':''}{o.customerName}<small>{[o.address.street,o.address.number,o.address.neighborhood,o.address.city].filter(Boolean).join(', ')}</small></span><b>{money(o.totalCents)}</b>
        </button>
      })}
      <label>Motoboy disponível<select value={rider} onChange={e=>setRider(e.target.value)} disabled={!people.length||busy}>
        <option value="">{people.length?'Selecione o motoboy':'Todos em rota ou indisponíveis'}</option>
        {people.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
      </select></label>
      <button className="pos-primary" disabled={busy||!chosen.length||!people.some(u=>String(u.id)===rider)} onClick={()=>send()}>Enviar rota{chosen.length?' ('+chosen.length+')':''}</button>
    </section>
    <div>
      <section className="pos-card"><h2>Entregas em andamento <span>{active.length}</span></h2>
        {!active.length&&<p>Nenhum pedido em rota.</p>}
        {active.map(o=><div className="pos-line" key={o.deliveryId}><span>#{o.orderId} · {o.courierName}<small>Parada {o.stopOrder}</small></span><b>{o.status==='IN_ROUTE'?'Em rota':'Aguardando saída'}</b></div>)}
      </section>
      <section className="pos-card"><h2>Acertos <span>{due.length}</span></h2>
        {!due.length?<p>Sem valores pendentes.</p>:!shift&&<p>Abra o caixa da frente para receber.</p>}
        {due.map(o=><div className="pos-line" key={o.delivery_id}><span>#{o.order_id} · {o.courier_name}<small>{method[o.received_method]} · {money(o.received_cents)}</small></span>
          <button className="pos-primary" disabled={!shift||busy} onClick={()=>send(o)}>Receber</button></div>)}
      </section>
    </div>
  </div>;
}
