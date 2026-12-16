import {chooseChannel} from '../../lib/orderChannel.js';
import {useEffect,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import api from '../../services/api';
import './OrderModes.css';
import {Front,Icon} from '../../components/House';

export default function AtendimentoMesa(){
 const navigate=useNavigate();
 const tableNumber=sessionStorage.getItem('ks_table_number');
 const tableSession=sessionStorage.getItem('ks_table_session');
 const [operation,setOperation]=useState({});
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');

 useEffect(()=>{
  if(!tableNumber||!tableSession?.startsWith('v2.')){navigate('/',{replace:true});return undefined;}
  chooseChannel('TABLE');
  let active=true;
  Promise.all([api.get('/public/menu'),api.get('/public/table/access',{headers:{'X-Table-Session':tableSession}})]).then(([{data},visit])=>{if(active){if(String(visit.data.tableNumber)!==tableNumber){navigate('/',{replace:true});return;}setOperation(data.operation||{});setError('');}}).catch(reason=>{if(active)setError(reason.message||'Não foi possível consultar as opções desta mesa.');}).finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[navigate,tableNumber,tableSession]);

 const directOrder=operation.tableOrderEnabled===true;
 return <Front view="pedido"
  action={<button className="house-link" onClick={()=>navigate('/conta')}><Icon name="receipt"/>Ver conta</button>}
  footer={<><button className="house-link" onClick={()=>navigate('/')}><Icon name="back"/>Voltar ao site</button><span>Lorena, SP</span></>}>
  <p className="table-number">Mesa {String(tableNumber).padStart(2,'0')}</p>
  <h1>Como quer pedir?</h1>
  {error&&<div className="house-error" role="alert">{error} <button className="house-link" onClick={()=>location.reload()}>Tentar novamente</button></div>}
  <div className="order-modes">
   <button type="button" className="order-mode" onClick={()=>navigate('/cardapio?modo=garcom')}>
    <span className="mode-title"><Icon name="book"/>Com o garçom</span>
    <span className="mode-explain">Escolha os sabores e chame o garçom. Ele vem à mesa anotar seu pedido.</span>
    <span className="mode-go">Ver cardápio digital <Icon name="arrow"/></span>
   </button>
   <button type="button" className="order-mode" disabled={loading||!directOrder} onClick={()=>navigate('/cardapio?modo=celular')}>
    <span className="mode-title"><Icon name="phone"/>Pelo celular</span>
    <span className="mode-explain">{loading?'Consultando disponibilidade…':directOrder?'Escolha os itens, confira o total e envie direto ao caixa, sem esperar pelo garçom.':'O pedido pelo celular está indisponível. Use o cardápio digital para chamar o garçom.'}</span>
    {directOrder&&<span className="mode-go">Montar meu pedido <Icon name="arrow"/></span>}
   </button>
  </div>
 </Front>;
}
