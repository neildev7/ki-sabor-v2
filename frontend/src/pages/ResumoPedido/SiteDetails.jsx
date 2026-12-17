import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import api from '../../services/api';
import {money as formatarReais} from '../../components/PizzaConfigurator.jsx';

function DadosDoPedidoOnline(
 {delivery: entrega,contact: contato,onContact,onEdit,busy: ocupado,quote: cotacao,setQuote,setBlocked}
) {
 const [operacao,setOperation]=useState(null);
 const [endereco,setAddress]=useState({cep:'',number:'',street:'',complement:'',reference:'',demoPoint:'MATRIZ'});
 const [erro,definirErro]=useState('');
 const [carregando,definirCarregamento]=useState(false);
 const disponivel=entrega?operacao?.deliveryEnabled:operacao?.pickupEnabled;
 const simulado=entrega&&operacao?.demoDelivery;
 useEffect(()=>{
   let ativo=true;
   api.get('/public/menu').then(({data: dados})=>{if(ativo)setOperation(dados.operation)})
    .catch(e=>{if(ativo)definirErro(e.message)});
   return ()=>{ativo=false};
 },[]);
 useEffect(()=>{setBlocked(!disponivel||carregando)},[disponivel,carregando,setBlocked]);
 useEffect(()=>{
   if(!cotacao)return;
   const temporizador=setTimeout(()=>{setQuote(null);definirErro('Cotação vencida. Calcule o frete novamente.')},Math.max(0,cotacao.until-Date.now()));
   return ()=>clearTimeout(temporizador);
 },[cotacao,setQuote]);
 function edit(campo,valor){
   onEdit();
   setAddress(prev=>({...prev,[campo]:valor}));
   setQuote(null);definirErro('');
 }
 async function calculate(){
   if(carregando||ocupado)return;
   if(!simulado&&(endereco.cep.replace(/\D/g,'').length!==8||!endereco.number.trim()))return definirErro('Informe o CEP e o número do imóvel.');
   definirCarregamento(true);definirErro('');
   try{
     const {data: dados}=await api.post('/public/delivery/quote',simulado?{demoPoint:endereco.demoPoint}:endereco);
     setQuote({...dados,until:Date.now()+dados.expiresInSeconds*1000});
     onEdit();
   }catch(e){definirErro(e.message)}
   finally{definirCarregamento(false)}
 }
 return (
  <section className="site-details">
   <h2>{entrega?'Dados da entrega':'Quem vai retirar?'}</h2>
   {!entrega&&<p>Retire e pague no caixa da frente. Acompanhe o preparo pelo número do pedido.</p>}
   {operacao&&!disponivel&&<p className="house-error" role="alert">Esta modalidade está indisponível no momento.</p>}
   {simulado&&<p className="site-sample">Entrega de demonstração. Use dados fictícios. Os destinos e o frete são simulados.</p>}
   <fieldset disabled={ocupado||carregando}>
    <label>Nome<input autoComplete="name" value={contato.customerName} maxLength={120} onChange={e=>onContact({...contato,customerName:e.target.value})}/></label>
    <label>Telefone com DDD<input type="tel" autoComplete="tel" inputMode="tel" value={contato.customerPhone} maxLength={20} onChange={e=>onContact({...contato,customerPhone:e.target.value})}/></label>
    {entrega&&operacao&&(simulado?<label>Destino de teste<select value={endereco.demoPoint} onChange={e=>edit('demoPoint',e.target.value)}>
      <option value="MATRIZ">Praça da Matriz, Centro</option><option value="ESTACAO">Praça da Estação, Centro</option>
    </select></label>:<>
     <div className="site-address"><label>CEP<input inputMode="numeric" autoComplete="postal-code" maxLength={9} value={endereco.cep} onChange={e=>edit('cep',e.target.value)}/></label>
      <label>Número<input maxLength={30} value={endereco.number} onChange={e=>edit('number',e.target.value)}/></label></div>
     <label>Rua (para CEP geral)<input autoComplete="address-line1" maxLength={100} value={endereco.street} onChange={e=>edit('street',e.target.value)}/></label>
     <label>Complemento (opcional)<input maxLength={120} value={endereco.complement} onChange={e=>edit('complement',e.target.value)}/></label>
     <label>Referência (opcional)<input maxLength={180} value={endereco.reference} onChange={e=>edit('reference',e.target.value)}/></label>
    </>)}
    {entrega&&disponivel&&!cotacao&&<button type="button" className="house-action" onClick={calculate}>{carregando?'Calculando…':'Calcular frete'}</button>}
   </fieldset>
   <Link to="/privacidade" target="_blank" rel="noopener">Como usamos seus dados</Link>
   {erro&&<p role="alert" className="house-error">{erro}</p>}
   {cotacao&&<div className="site-destination" role="status"><strong>{cotacao.address.formatted}</strong><p>Frete de {formatarReais(cotacao.feeCents)} · pagamento na entrega</p></div>}
  </section>
 );
}

export { DadosDoPedidoOnline as default };
