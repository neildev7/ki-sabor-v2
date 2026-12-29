import {useEffect,useRef,useState} from 'react';
import api from '../../services/api';

const requestKey=()=>globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2);

export default function Loyalty(){
 const [data,setData]=useState(null),[rule,setRule]=useState({active:false,rate:'',expiry:''});
 const [reward,setReward]=useState({name:'',points:''}),[search,setSearch]=useState(''),[found,setFound]=useState([]);
 const [customer,setCustomer]=useState(''),[selectedReward,setSelectedReward]=useState('');
 const [recipient,setRecipient]=useState(''),[accountSearch,setAccountSearch]=useState('');
 const [history,setHistory]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const key=useRef(null);
 async function load(){
  const {data:d}=await api.get('/staff/admin/loyalty?search='+encodeURIComponent(accountSearch));
  setData(d);setRule({active:!!d.rule.active,rate:d.rule.cents_per_point??'',expiry:d.rule.expiry_days??''});
 }
 useEffect(()=>{let live=true;api.get('/staff/admin/loyalty').then(({data:d})=>{
  if(live){setData(d);setRule({active:!!d.rule.active,rate:d.rule.cents_per_point??'',expiry:d.rule.expiry_days??''})}
 }).catch(e=>{if(live)setError(e.message)});return()=>{live=false}},[]);
 async function save(action,message){
  if(busy)return;
  setBusy(true);setError('');setNotice('');
  try{await action();await load();setNotice(message)}catch(e){setError(e.message)}finally{setBusy(false)}
 }
 async function searchCustomers(e){
  e.preventDefault();setError('');
  try{const {data:d}=await api.get('/staff/customers?search='+encodeURIComponent(search));setFound(d.customers)}catch(e){setError(e.message)}
 }
 async function showHistory(id){
  setError('');try{const {data:d}=await api.get('/staff/admin/loyalty/accounts/'+id+'/history');setHistory({id,...d})}catch(e){setError(e.message)}
 }
 if(!data)return <section className="gerencia-card"><h3>Fidelidade</h3>{error?<p role="alert">{error}</p>:<p role="status">Carregando programa…</p>}</section>;
 return <div className="gerencia-grid">
  <section className="gerencia-card"><h3>Programa de fidelidade</h3>
   <p>Os pontos são calculados sobre o valor dos produtos de pedidos finalizados. A regra vale para novos fechamentos.</p>
   <form className="gerencia-product-form" onSubmit={e=>{e.preventDefault();save(()=>api.put('/staff/admin/loyalty/program',{
    active:rule.active,centsPerPoint:rule.rate===''?null:Number(rule.rate),expiryDays:rule.expiry===''?null:Number(rule.expiry)
   }),'Regra salva.')}}>
    <label>Gerar pontos<input type="checkbox" checked={rule.active} onChange={e=>setRule({...rule,active:e.target.checked})}/></label>
    <label>Centavos por ponto<input type="number" min="1" required={rule.active} value={rule.rate} onChange={e=>setRule({...rule,rate:e.target.value})}/></label>
    <label>Validade em dias, opcional<input type="number" min="1" max="3650" value={rule.expiry} onChange={e=>setRule({...rule,expiry:e.target.value})}/></label>
    <button className="gerencia-primary" disabled={busy}>Salvar regra</button>
   </form>
  </section>
  <section className="gerencia-card"><h3>Benefícios</h3>
   {data.rewards.map(r=><div className="gerencia-row" key={r.id}><span><strong>{r.name}</strong><small>{r.points} pontos · {r.active?'Ativo':'Inativo'}</small></span>
    <button disabled={busy} onClick={()=>save(()=>api.put('/staff/admin/loyalty/rewards/'+r.id,{active:!r.active}),'Benefício atualizado.')}>{r.active?'Desativar':'Ativar'}</button></div>)}
   <form className="gerencia-product-form" onSubmit={e=>{e.preventDefault();save(async()=>{await api.post('/staff/admin/loyalty/rewards',reward);setReward({name:'',points:''})},'Benefício criado.')}}>
    <label>Nome do benefício<input required value={reward.name} onChange={e=>setReward({...reward,name:e.target.value})}/></label>
    <label>Custo em pontos<input required type="number" min="1" value={reward.points} onChange={e=>setReward({...reward,points:e.target.value})}/></label>
    <button className="gerencia-primary" disabled={busy}>Criar benefício</button>
   </form>
  </section>
  <section className="gerencia-card"><h3>Participantes</h3>
   <form className="gerencia-product-form" onSubmit={searchCustomers}>
    <label>Buscar cliente cadastrado<input required value={search} onChange={e=>setSearch(e.target.value)}/></label>
    <button className="gerencia-primary">Buscar</button>
   </form>
   {found.map(c=><div className="gerencia-row" key={c.id}><span>{c.name} · #{c.id}</span>
    <button disabled={busy} onClick={()=>save(()=>api.post('/staff/admin/loyalty/accounts',{customerId:c.id}),'Participante inscrito.')}>Inscrever</button></div>)}
   <form className="gerencia-product-form" onSubmit={async e=>{e.preventDefault();try{await load()}catch(e){setError(e.message)}}}>
    <label>Filtrar participantes pelo nome<input value={accountSearch} onChange={e=>setAccountSearch(e.target.value)}/></label>
    <button className="gerencia-primary">Filtrar</button>
   </form>
   {data.accounts.map(a=><div className="gerencia-row" key={a.customer_id}><span><strong>{a.name} · #{a.customer_id}</strong><small>{a.balance} pontos disponíveis</small></span>
    <button onClick={()=>showHistory(a.customer_id)}>Histórico</button></div>)}
  </section>
  <section className="gerencia-card"><h3>Resgatar benefício</h3>
   <p>Registre o resgate após entregar o benefício ao cliente.</p>
   <form className="gerencia-product-form" onChange={()=>{key.current=null}} onSubmit={e=>{
    e.preventDefault();key.current??=requestKey();save(async()=>{await api.post('/staff/admin/loyalty/redemptions',{customerId:customer,rewardId:selectedReward,requestKey:key.current});key.current=null},'Resgate registrado.');
   }}>
    <label>Participante<select required value={customer} onChange={e=>setCustomer(e.target.value)}><option value="">Escolha</option>{data.accounts.map(a=><option key={a.customer_id} value={a.customer_id}>{a.name} · #{a.customer_id} · {a.balance} pontos</option>)}</select></label>
    <label>Benefício<select required value={selectedReward} onChange={e=>setSelectedReward(e.target.value)}><option value="">Escolha</option>{data.rewards.filter(r=>r.active).map(r=><option key={r.id} value={r.id}>{r.name} · {r.points} pontos</option>)}</select></label>
    <button className="gerencia-primary" disabled={busy}>Registrar resgate</button>
   </form>
  </section>
  <section className="gerencia-card"><h3>Créditos sem cliente identificado</h3>
   <p>Vincule somente quando a equipe confirmar a pessoa que fez a compra.</p>
   <label>Participante<select value={recipient} onChange={e=>setRecipient(e.target.value)}><option value="">Escolha</option>{data.accounts.map(a=><option key={a.customer_id} value={a.customer_id}>{a.name} · #{a.customer_id}</option>)}</select></label>
   {data.pending.map(p=><div className="gerencia-row" key={p.order_id}><span>Pedido #{p.order_id} · {p.points} pontos</span>
    <button disabled={busy||!recipient} onClick={()=>save(()=>api.post('/staff/admin/loyalty/assignments',{orderId:p.order_id,customerId:recipient}),'Crédito vinculado ao participante.')}>Vincular ao participante escolhido</button></div>)}
  </section>
  {history&&<section className="gerencia-card"><h3>Histórico do participante #{history.id}</h3>
   <h4>Créditos</h4>{history.credits.map(c=><p key={c.order_id}>Pedido #{c.order_id} · {c.points} pontos · {c.expires_at?'Validade '+new Date(c.expires_at).toLocaleDateString('pt-BR'):'Sem vencimento'}</p>)}
   <h4>Resgates</h4>{history.redemptions.map(r=><p key={r.id}>#{r.id} · {r.name} · {r.points} pontos</p>)}
  </section>}
  {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 </div>;
}
