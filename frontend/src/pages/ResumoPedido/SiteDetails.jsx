import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import api from '../../services/api';
import {money} from '../../components/PizzaConfigurator.jsx';

export default function SiteDetails({delivery,contact,onContact,onEdit,busy,quote,setQuote,setBlocked}){
 const [operation,setOperation]=useState(null);
 const [address,setAddress]=useState({cep:'',number:'',street:'',complement:'',reference:'',demoPoint:'MATRIZ'});
 const [error,setError]=useState('');
 const [loading,setLoading]=useState(false);
 const available=delivery?operation?.deliveryEnabled:operation?.pickupEnabled;
 const demo=delivery&&operation?.demoDelivery;
 useEffect(()=>{
   let active=true;
   api.get('/public/menu').then(({data})=>{if(active)setOperation(data.operation)})
    .catch(e=>{if(active)setError(e.message)});
   return ()=>{active=false};
 },[]);
 useEffect(()=>{setBlocked(!available||loading)},[available,loading,setBlocked]);
 useEffect(()=>{
   if(!quote)return;
   const timer=setTimeout(()=>{setQuote(null);setError('Cotação vencida. Calcule o frete novamente.')},Math.max(0,quote.until-Date.now()));
   return ()=>clearTimeout(timer);
 },[quote,setQuote]);
 function edit(field,value){
   onEdit();
   setAddress(prev=>({...prev,[field]:value}));
   setQuote(null);setError('');
 }
 async function calculate(){
   if(loading||busy)return;
   if(!demo&&(address.cep.replace(/\D/g,'').length!==8||!address.number.trim()))return setError('Informe o CEP e o número do imóvel.');
   setLoading(true);setError('');
   try{
     const {data}=await api.post('/public/delivery/quote',demo?{demoPoint:address.demoPoint}:address);
     setQuote({...data,until:Date.now()+data.expiresInSeconds*1000});
     onEdit();
   }catch(e){setError(e.message)}
   finally{setLoading(false)}
 }
 return <section className="site-details">
  <h2>{delivery?'Dados da entrega':'Quem vai retirar?'}</h2>
  {!delivery&&<p>Retire e pague no caixa da frente. Acompanhe o preparo pelo número do pedido.</p>}
  {operation&&!available&&<p className="house-error" role="alert">Esta modalidade está indisponível no momento.</p>}
  {demo&&<p className="site-sample">Entrega de demonstração. Use dados fictícios. Os destinos e o frete são simulados.</p>}
  <fieldset disabled={busy||loading}>
   <label>Nome<input autoComplete="name" value={contact.customerName} maxLength={120} onChange={e=>onContact({...contact,customerName:e.target.value})}/></label>
   <label>Telefone com DDD<input type="tel" autoComplete="tel" inputMode="tel" value={contact.customerPhone} maxLength={20} onChange={e=>onContact({...contact,customerPhone:e.target.value})}/></label>
   {delivery&&operation&&(demo?<label>Destino de teste<select value={address.demoPoint} onChange={e=>edit('demoPoint',e.target.value)}>
     <option value="MATRIZ">Praça da Matriz, Centro</option><option value="ESTACAO">Praça da Estação, Centro</option>
   </select></label>:<>
    <div className="site-address"><label>CEP<input inputMode="numeric" autoComplete="postal-code" maxLength={9} value={address.cep} onChange={e=>edit('cep',e.target.value)}/></label>
     <label>Número<input maxLength={30} value={address.number} onChange={e=>edit('number',e.target.value)}/></label></div>
    <label>Rua (para CEP geral)<input autoComplete="address-line1" maxLength={100} value={address.street} onChange={e=>edit('street',e.target.value)}/></label>
    <label>Complemento (opcional)<input maxLength={120} value={address.complement} onChange={e=>edit('complement',e.target.value)}/></label>
    <label>Referência (opcional)<input maxLength={180} value={address.reference} onChange={e=>edit('reference',e.target.value)}/></label>
   </>)}
   {delivery&&available&&!quote&&<button type="button" className="house-action" onClick={calculate}>{loading?'Calculando…':'Calcular frete'}</button>}
  </fieldset>
  <Link to="/privacidade" target="_blank" rel="noopener">Como usamos seus dados</Link>
  {error&&<p role="alert" className="house-error">{error}</p>}
  {quote&&<div className="site-destination" role="status"><strong>{quote.address.formatted}</strong><p>Frete de {money(quote.feeCents)} · pagamento na entrega</p></div>}
 </section>;
}
