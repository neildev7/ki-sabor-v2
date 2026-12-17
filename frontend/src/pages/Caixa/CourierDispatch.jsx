import {useEffect,useCallback,useRef,useState} from 'react';
import api from '../../services/api';

const cabecalhos={'X-KS-Register':'FRONT'};
const metodo={CASH:'Dinheiro',PIX:'Pix',CARD:'Cartão',OTHER:'Outro'};
const formatarReais=c=>(Number(c)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const region=a=>[a?.city,a?.neighborhood].map(valor=>String(valor||'').trim()).filter(Boolean).join(' / ').normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/\s+/g,' ').toLowerCase();

function DespachoDeEntregas({shift: turno,onCount,reload: recarregar}) {
  const [{waiting,active: ativo,people,due: valorDevido},update]=useState({waiting:[],active:[],people:[],due:[]});
  const [chosen,escolher]=useState([]),[rider,setRider]=useState('');
  const [ocupado,definirOcupado]=useState(false),[erro,definirErro]=useState(''),[aviso,definirAviso]=useState('');
  const sequence=useRef(0);
  const carregar=useCallback(async()=>{
    const solicitar=++sequence.current;
    try{
      const [w,a,p,d]=await Promise.all([
        api.get('/staff/delivery/ready',{headers: cabecalhos}),api.get('/staff/delivery/active',{headers: cabecalhos}),
        api.get('/staff/delivery/couriers',{headers: cabecalhos}),api.get('/staff/delivery/settlements',{headers: cabecalhos})
      ]);
      if(solicitar!==sequence.current)return;
      const waiting=w.data.deliveries,ativo=a.data.deliveries,valorDevido=d.data.settlements;
      update({waiting,active: ativo,due: valorDevido,people:p.data.couriers.filter(u=>!ativo.some(o=>o.courierId===u.id))});
      escolher(ids=>ids.filter(id=>waiting.some(o=>o.deliveryId===id)));
      onCount(waiting.length+valorDevido.length);
    }catch(e){definirErro(e.message)}
  },[onCount]);
  useEffect(()=>{carregar();const id=setInterval(carregar,10000);return()=>clearInterval(id)},[carregar]);
  const first=waiting.find(o=>o.deliveryId===chosen[0]);
  async function enviar(item){
    if(ocupado)return;
    if(item&&(!turno||!window.confirm('Confirmar recebimento de '+formatarReais(item.received_cents)+' de '+item.courier_name+' no caixa da frente?')))return;
    definirOcupado(true);definirErro('');definirAviso('');
    try{
      if(item){
        await api.post(`/staff/delivery/${item.delivery_id}/settle`,{},{
          headers:{...cabecalhos,'X-KS-Shift':String(turno),'Idempotency-Key':crypto.randomUUID()}
        });
        definirAviso('Acerto do pedido #'+item.order_id+' registrado.');await recarregar();
      }else{
        await api.post('/staff/delivery/batch',{deliveryIds:chosen,courierUserId:Number(rider)},{headers: cabecalhos});
        definirAviso('Rota enviada ao motoboy.');escolher([]);setRider('');
      }
    }catch(e){definirErro(e.message)}
    finally{await carregar();definirOcupado(false)}
  }
  return (
    <div className="pos-dispatch">
      {erro&&<p role="alert" className="house-error">{erro} <button onClick={()=>{definirErro('');carregar()}}>Atualizar</button></p>}
      {aviso&&<p role="status">{aviso}</p>}
      <section className="pos-card"><h2>Montar rota <span>{waiting.length}</span></h2>
        <p>Escolha até 3 pedidos da mesma cidade e bairro na ordem de entrega.</p>
        {!waiting.length&&<div className="pos-quiet">Os pedidos aparecem aqui após a conferência.</div>}
        {waiting.map(o=>{
          const n=chosen.indexOf(o.deliveryId);
          return (
            <button className="pos-line" key={o.deliveryId} aria-pressed={n>=0}
              disabled={ocupado||(n<0&&(chosen.length>=3||(first&&region(first.address)!==region(o.address))))}
              onClick={()=>escolher(n>=0?chosen.filter(id=>id!==o.deliveryId):[...chosen,o.deliveryId])}>
              <strong>{n>=0?n+1:'+'}</strong><span>#{o.orderId} · {o.entrySource==='WHATSAPP'?'WhatsApp · ':''}{o.customerName}<small>{[o.address.street,o.address.number,o.address.neighborhood,o.address.city].filter(Boolean).join(', ')}</small></span><b>{formatarReais(o.totalCents)}</b>
            </button>
          );
        })}
        <label>Motoboy disponível<select value={rider} onChange={e=>setRider(e.target.value)} disabled={!people.length||ocupado}>
          <option value="">{people.length?'Selecione o motoboy':'Todos em rota ou indisponíveis'}</option>
          {people.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
        </select></label>
        <button className="pos-primary" disabled={ocupado||!chosen.length||!people.some(u=>String(u.id)===rider)} onClick={()=>enviar()}>Enviar rota{chosen.length?' ('+chosen.length+')':''}</button>
      </section>
      <div>
        <section className="pos-card"><h2>Entregas em andamento <span>{ativo.length}</span></h2>
          {!ativo.length&&<p>Nenhum pedido em rota.</p>}
          {ativo.map(o=><div className="pos-line" key={o.deliveryId}><span>#{o.orderId} · {o.courierName}<small>Parada {o.stopOrder}</small></span><b>{o.status==='IN_ROUTE'?'Em rota':'Aguardando saída'}</b></div>)}
        </section>
        <section className="pos-card"><h2>Acertos <span>{valorDevido.length}</span></h2>
          {!valorDevido.length?<p>Sem valores pendentes.</p>:!turno&&<p>Abra o caixa da frente para receber.</p>}
          {valorDevido.map(o=><div className="pos-line" key={o.delivery_id}><span>#{o.order_id} · {o.courier_name}<small>{metodo[o.received_method]} · {formatarReais(o.received_cents)}</small></span>
            <button className="pos-primary" disabled={!turno||ocupado} onClick={()=>enviar(o)}>Receber</button></div>)}
        </section>
      </div>
    </div>
  );
}

export { DespachoDeEntregas as default };
