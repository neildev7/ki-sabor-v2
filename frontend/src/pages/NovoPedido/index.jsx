import {currentDesk as postoAtual} from '../../lib/desk';
import PedidoDaMesa from './TableOrder';
import {terms as termos,productMatch as produtoCorresponde} from '../../lib/menuSearch';
import {useEffect,useMemo,useRef,useState} from 'react';
import api from '../../services/api';
import ConfiguradorDePizza,{money as formatarReais} from '../../components/PizzaConfigurator.jsx';
import './NovoPedido.css';
import './NovoPedidoV9.css';
export default function NovoPedido(){
 const posto=postoAtual();
 return posto==='FRONT'?<CounterOrder/>:<PedidoDaMesa desk={posto}/>;
}
function CounterOrder(){
 const [menu,definirCardapio]=useState({products:[],sizes:[],overrides:[],crusts:[]});
 const [carregando,definirCarregamento]=useState(true),[erro,definirErro]=useState(''),[mensagem,setMessage]=useState(''),[sending,setSending]=useState(false);
 const [canal,setChannel]=useState('COUNTER'),[nomeCliente,setCustomerName]=useState(''),[telefoneCliente,setCustomerPhone]=useState(''),[busca,definirBusca]=useState(''),[selecionado,definirSelecao]=useState(null),[itens,definirItens]=useState([]);
 const chave=useRef(null);
 const editor=useRef(null),fechamentoDoPedido=useRef(null),catalogo=useRef(null);
 function reveal(secao){
  if(window.matchMedia('(max-width:850px)').matches)requestAnimationFrame(()=>secao.current?.scrollIntoView({block:'start'}));
 }
 useEffect(()=>{api.get('/public/menu').then(({data: dados})=>definirCardapio(dados)).catch(e=>definirErro(e.message)).finally(()=>definirCarregamento(false));},[]);
 const filtered=useMemo(()=>{
   const consulta=termos(busca);
   return menu.products.filter(produto=>produtoCorresponde(produto,consulta));
 },[menu.products,busca]);
 const total=useMemo(()=>itens.reduce((soma,i)=>soma+i.estimateCents,0),[itens]);
 function addItem(item){reveal(fechamentoDoPedido);definirItens(anterior=>[...anterior,item]);definirSelecao(null);chave.current=null;definirErro('');}
 function removeItem(id){definirItens(anterior=>anterior.filter(i=>i.key!==id));chave.current=null;}
 async function findCustomer(){const telefone=telefoneCliente.replace(/\D/g,'');if(telefone.length<10||telefone.length>13)return definirErro('Informe DDD e telefone para buscar o cliente.');try{const {data: dados}=await api.get(`/staff/pdv/customers/lookup?phone=${encodeURIComponent(telefone)}`);if(dados.customer){setCustomerName(dados.customer.name);setMessage('Cliente encontrado.');definirErro('');}else{setMessage('');definirErro('Cliente não encontrado. Continue informando os dados manualmente.');}}catch(e){definirErro(e.message)}}
 async function enviarFormulario(e){e.preventDefault();if(sending||!itens.length)return;if(canal==='PHONE'&&(!nomeCliente.trim()||telefoneCliente.replace(/\D/g,'').length<10))return definirErro('Pedidos por telefone exigem nome e número com DDD.');setSending(true);definirErro('');setMessage('');if(!chave.current)chave.current=crypto.randomUUID();try{
  const {data: dados}=await api.post('/staff/pdv/counter-order',{channel: canal,customerName:nomeCliente.trim(),customerPhone:telefoneCliente.replace(/\D/g,''),items:itens.map(i=>({flavorIds:i.flavorIds,sliceCounts:i.sliceCounts,sizeCode:i.sizeCode,quantity:i.quantity,crustId:i.crustId,notes:i.notes}))},{headers:{'Idempotency-Key':chave.current}});
  definirItens([]);chave.current=null;setMessage(`Pedido #${dados.orderId} confirmado. Produção avisada. Receba no caixa da frente. Total: ${formatarReais(dados.totalCents)}.`);setCustomerName('');setCustomerPhone('');
 }catch(e){definirErro(e.message)}finally{setSending(false)}}
 return (
  <div className="np-page np-v9">
  {erro&&<div className="np-error" role="alert">{erro}</div>}{mensagem&&<div className="np-success" role="status">{mensagem}</div>}
  {carregando?<p>Buscando cardápio...</p>:<div className="np-v9-grid">
    <section ref={catalogo} className="np-v9-panel np-v9-menu"><div className="np-v9-panel-head"><h3>01 · Produtos</h3><small>{filtered.length} opções</small></div><input value={busca} onChange={e=>definirBusca(e.target.value)} placeholder="Buscar sabor ou ingrediente" aria-label="Buscar no cardápio" type="search"/><div className="np-v9-product-list">{filtered.map(p=><button key={p.id} type="button" aria-pressed={selecionado?.id===p.id} onClick={()=>{definirSelecao(p);reveal(editor)}} className={selecionado?.id===p.id?'selected':''}><span><strong>{p.name}</strong><small>{p.category}</small></span><b>{formatarReais(p.price_cents)}</b></button>)}{!filtered.length&&<p>Nenhum produto encontrado. Tente outro nome.</p>}</div></section>
    <section ref={editor} className="np-v9-panel np-v9-editor"><div className="np-v9-panel-head"><h3>02 · Personalização</h3></div>{selecionado?<ConfiguradorDePizza key={selecionado.id} product={selecionado} mode="cashier" menu={menu} onClose={()=>{definirSelecao(null);reveal(catalogo)}} onAdd={addItem}/>:<div className="np-v9-select-product"><strong>Selecione um produto</strong><p>Escolha um dos produtos para definir tamanho, sabores e borda.</p></div>}</section>
    <section ref={fechamentoDoPedido} className="np-v9-panel np-v9-checkout"><div className="np-v9-panel-head"><h3>03 · Conferência</h3><button type="button" className="house-link more-products" onClick={()=>reveal(catalogo)}>Mais itens</button><small>{itens.length} itens</small></div><form onSubmit={enviarFormulario}><label>Tipo de atendimento<select value={canal} onChange={e=>{setChannel(e.target.value);chave.current=null}}><option value="COUNTER">Balcão da frente</option><option value="PHONE">Telefone</option><option value="PICKUP">Retirada</option></select></label><label>Nome do cliente<input value={nomeCliente} maxLength={120} onChange={e=>{setCustomerName(e.target.value);chave.current=null}} placeholder={canal==='PHONE'?'Obrigatório para telefone':'Opcional'}/></label><label>Telefone com DDD<input value={telefoneCliente} inputMode="tel" maxLength={24} onChange={e=>{setCustomerPhone(e.target.value);chave.current=null}} placeholder="DDD + número"/></label><button className="np-v9-lookup" type="button" onClick={findCustomer}>Consultar cadastro</button>
    <div className="np-v9-items">{itens.length?itens.map(i=><article key={i.key}><strong>{i.flavorNames.join(' / ')}</strong><small>{i.quantity}× {i.sizeName}{i.flavorNames.length>1?` · ${i.sliceCounts.join(' / ')} fatias`:''}{i.crustName?` · Borda: ${i.crustName}`:''}</small><div><b>{formatarReais(i.estimateCents)}</b><button type="button" onClick={()=>removeItem(i.key)}>Remover</button></div></article>):<p>Os produtos adicionados aparecerão aqui.</p>}</div><div className="np-v9-total"><span>Total estimado</span><strong>{formatarReais(total)}</strong></div><button className="np-primary" type="submit" disabled={!itens.length||sending}>{sending?'Confirmando...':'Enviar pedido para produção'}</button></form></section>
  </div>}
  </div>
 );
}
