import {chooseChannel as escolherCanal} from '../../lib/orderChannel.js';
import {useEffect,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import api from '../../services/api';
import './OrderModes.css';
import {Front as EntradaDaCasa,Icon as Icone} from '../../components/House';

export default function AtendimentoMesa(){
 const navegar=useNavigate();
 const numeroMesa=sessionStorage.getItem('ks_table_number');
 const sessaoMesa=sessionStorage.getItem('ks_table_session');
 const [operacao,setOperation]=useState({});
 const [carregando,definirCarregamento]=useState(true);
 const [erro,definirErro]=useState('');

 useEffect(()=>{
  if(!numeroMesa||!sessaoMesa?.startsWith('v2.')){navegar('/',{replace:true});return undefined;}
  escolherCanal('TABLE');
  let ativo=true;
  Promise.all([api.get('/public/menu'),api.get('/public/table/access',{headers:{'X-Table-Session':sessaoMesa}})]).then(([{data: dados},visit])=>{if(ativo){if(String(visit.data.tableNumber)!==numeroMesa){navegar('/',{replace:true});return;}setOperation(dados.operation||{});definirErro('');}}).catch(motivo=>{if(ativo)definirErro(motivo.message||'Não foi possível consultar as opções desta mesa.');}).finally(()=>{if(ativo)definirCarregamento(false);});
  return ()=>{ativo=false;};
 },[navegar,numeroMesa,sessaoMesa]);

 const directOrder=operacao.tableOrderEnabled===true;
 return (
  <EntradaDaCasa view="pedido"
   action={<button className="house-link" onClick={()=>navegar('/conta')}><Icone name="receipt"/>Ver conta</button>}
   footer={<><button className="house-link" onClick={()=>navegar('/')}><Icone name="back"/>Voltar ao site</button><span>Lorena, SP</span></>}>
   <p className="table-number">Mesa {String(numeroMesa).padStart(2,'0')}</p>
   <h1>Como quer pedir?</h1>
   {erro&&<div className="house-error" role="alert">{erro} <button className="house-link" onClick={()=>location.reload()}>Tentar novamente</button></div>}
   <div className="order-modes">
    <button type="button" className="order-mode" onClick={()=>navegar('/cardapio?modo=celular&dividir=1')}>
     <span className="mode-title"><Icone name="plus"/>Dividir a conta</span>
     <span className="mode-explain">Adicione as pessoas da mesa. Cada uma escolhe um nome e faz o próprio pedido; a conta mostra o total de cada pessoa.</span>
     <span className="mode-go">Adicionar pessoas <Icone name="arrow"/></span>
    </button>
    <button type="button" className="order-mode" onClick={()=>navegar('/cardapio?modo=garcom')}>
     <span className="mode-title"><Icone name="book"/>Com o garçom</span>
     <span className="mode-explain">Escolha os sabores e chame o garçom. Ele vem à mesa anotar seu pedido.</span>
     <span className="mode-go">Ver cardápio digital <Icone name="arrow"/></span>
    </button>
    <button type="button" className="order-mode" disabled={carregando||!directOrder} onClick={()=>navegar('/cardapio?modo=celular')}>
     <span className="mode-title"><Icone name="phone"/>Pelo celular</span>
     <span className="mode-explain">{carregando?'Consultando disponibilidade…':directOrder?'Escolha os itens, confira o total e envie direto ao caixa, sem esperar pelo garçom.':'O pedido pelo celular está indisponível. Use o cardápio digital para chamar o garçom.'}</span>
     {directOrder&&<span className="mode-go">Montar meu pedido <Icone name="arrow"/></span>}
    </button>
   </div>
  </EntradaDaCasa>
 );
}
