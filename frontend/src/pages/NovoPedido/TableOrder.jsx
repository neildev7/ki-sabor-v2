import {useEffect,useMemo,useRef,useState} from 'react';
import {useNavigate,useSearchParams} from 'react-router-dom';
import {desks as postos} from '../../lib/desk';
import {terms as termos,productMatch as produtoCorresponde} from '../../lib/menuSearch';
import api from '../../services/api';
import {Dialog as CaixaDeDialogo,Icon as Icone,OvenLoading as CarregamentoForno} from '../../components/House';
import ConfiguradorDePizza,{money as formatarReais} from '../../components/PizzaConfigurator';

function PedidoDaMesa({desk: posto}) {
 const [params]=useSearchParams();
 const navegar=useNavigate();
 const [mesa,setTable]=useState(params.get('mesa')||'');
 const [menu,definirCardapio]=useState(null);
 const [mesas,setTables]=useState([]);
 const [categoria,definirCategoria]=useState('');
 const [consulta,setQuery]=useState('');
 const [selecionado,selecionar]=useState(null);
 const [itens,definirItens]=useState([]);
 const [ocupado,definirOcupado]=useState(false);
 const [erro,definirErro]=useState('');
 const [comprovante,setReceipt]=useState(null);
 const chave=useRef(null), fechamentoDoPedido=useRef(null), busca=useRef(null);
 useEffect(()=>{
  let ativo=true;
  Promise.all([api.get('/public/menu'),api.get('/staff/pdv/tables')])
   .then(([catalogo,room])=>{
    if(!ativo)return;
    const permitido=room.data.tables.filter(t=>t.floor===posto);
    setTables(permitido);
    setTable(t=>permitido.some(x=>String(x.number)===t)?t:'');
    definirCardapio(catalogo.data);
   }).catch(e=>{if(ativo)definirErro(e.message)});
  return ()=>{ativo=false};
 },[posto]);
 const categorias=useMemo(()=>[...new Set(menu?.products.map(p=>p.category).filter(Boolean))],[menu]);
 const produtos=useMemo(()=>{
  const q=termos(consulta);
  return (menu?.products||[]).filter(p=>(!categoria||p.category===categoria)&&produtoCorresponde(p,q));
 },[menu,categoria,consulta]);
 const total=itens.reduce((soma,item)=>soma+item.estimateCents,0);
 const contagem=itens.reduce((soma,item)=>soma+item.quantity,0);
 function update(proximo){
  chave.current=null;definirItens(proximo);definirErro('');
 }
 function add(item){
  update([...itens,item]);selecionar(null);
  setQuery('');definirCategoria('');
  requestAnimationFrame(()=>{if(window.matchMedia('(max-width:760px)').matches)fechamentoDoPedido.current?.scrollIntoView({block:'start'});else busca.current?.focus()});
 }
 async function enviar(){
  if(ocupado||!itens.length||!mesas.some(t=>String(t.number)===mesa))return;
  definirOcupado(true);definirErro('');
  chave.current??=crypto.randomUUID();
  try{
   const {data: dados}=await api.post('/staff/pdv/assisted',{
    tableNumber:Number(mesa),
    items:itens.map(({flavorIds,sliceCounts: quantidadesDeFatias,sizeCode: codigoTamanho,quantity: quantidade,crustId: bordaId,notes: observacoes,serviceTiming: momentoDeServir})=>
     ({flavorIds,sliceCounts: quantidadesDeFatias,sizeCode: codigoTamanho,quantity: quantidade,crustId: bordaId,notes: observacoes,serviceTiming: momentoDeServir}))
   },{headers:{'Idempotency-Key':chave.current,'X-KS-Register':posto}});
   update([]);setReceipt(dados);window.scrollTo(0,0);
  }catch(e){definirErro(e.message)}finally{definirOcupado(false)}
 }
 function leave(){
  if(!itens.length||window.confirm('Descartar os itens deste pedido e voltar ao caixa?'))navegar('/caixa');
 }
 if(!menu)return erro?<p role="alert">{erro} <button className="house-link" onClick={()=>location.reload()}>Tentar novamente</button></p>:<CarregamentoForno>Abrindo o cardápio do salão…</CarregamentoForno>;
 if(comprovante)return (
  <main className="table-receipt">
   <p>{postos[posto]} · Mesa {mesa}</p>
   <h2 role="status">Pedido #{comprovante.orderId} enviado à produção</h2>
   <p>Total de {formatarReais(comprovante.totalCents)}</p>
   <button className="house-action" onClick={()=>navegar('/caixa',{replace:true})}>Voltar ao caixa</button>
  </main>
 );
 return (
  <main className="table-order">
   <header>
    <button type="button" className="house-link" disabled={ocupado} onClick={leave}><Icone name="back"/>{postos[posto]}</button>
    <label>Mesa
     <select disabled={ocupado} value={mesa} onChange={e=>{setTable(e.target.value);chave.current=null}}>
      <option value="">Escolha a mesa</option>
      {mesas.map(t=><option key={t.id} value={t.number}>{t.number} · {Number(t.active_orders)?'Ocupada':'Livre'}</option>)}
     </select>
    </label>
   </header>
   <section className="table-catalog">
    <div className="table-search">
     <input ref={busca} type="search" placeholder="Buscar sabor ou ingrediente" aria-label="Buscar no cardápio" value={consulta} onChange={e=>setQuery(e.target.value)}/>
     <select aria-label="Categoria" value={categoria} onChange={e=>{definirCategoria(e.target.value);setQuery('')}}>
      <option value="">Tudo</option>
      {categorias.map(c=><option key={c} value={c}>{c}</option>)}
     </select>
    </div>
    <div className="table-products" key={categoria+':'+consulta}>
     {!produtos.length&&<p role="status">Nenhum produto encontrado.</p>}
     {produtos.map(p=><button key={p.id} disabled={ocupado} onClick={()=>selecionar(p)} aria-haspopup="dialog">
      <span><strong>{p.name}</strong><small>{p.description}</small></span><b>{formatarReais(p.price_cents)}</b><Icone name="plus"/>
     </button>)}
    </div>
   </section>
   <section className="table-ticket" ref={fechamentoDoPedido}>
    <h2>{mesa?'Mesa '+mesa:'Novo pedido'} <span>{contagem===1?'1 item':contagem+' itens'}</span></h2>
    {!itens.length&&<p>Escolha os itens no cardápio.</p>}
    {itens.map(i=><article key={i.key}>
     <strong>{i.quantity}× {i.flavorNames.join(' / ')}</strong><b>{formatarReais(i.estimateCents)}</b>
     {i.isPizza&&<small>{i.sizeName}{i.flavorNames.length>1?' · '+i.sliceCounts.join(' / ')+' fatias':''}{i.crustName?' · Borda de '+i.crustName:''}</small>}
     {i.isDrink&&<small>{i.serviceTiming==='NOW'?'Levar agora':'Junto com a pizza'}</small>}
     {i.notes&&<small>{i.notes}</small>}
     <button className="house-link" disabled={ocupado} onClick={()=>update(itens.filter(x=>x.key!==i.key))}>Remover</button>
    </article>)}
    <button className="house-link pick-more" disabled={ocupado} onClick={()=>{busca.current.focus();busca.current.scrollIntoView({block:'center'})}}>Adicionar mais itens</button>
    <div className="table-total"><span>Total estimado</span><strong>{formatarReais(total)}</strong></div>
    {erro&&<p role="alert" className="house-error">{erro}</p>}
    <button className="house-action" disabled={!itens.length||!mesa||ocupado} onClick={enviar}>
     {ocupado?'Enviando…':mesa?'Enviar pedido da mesa '+mesa:'Selecione uma mesa acima'}
    </button>
   </section>
   {selecionado&&<CaixaDeDialogo className="menu-dialog" label={'Personalizar '+selecionado.name} onClose={()=>selecionar(null)}>
    <ConfiguradorDePizza product={selecionado} menu={menu} mode="table" onClose={()=>selecionar(null)} onAdd={add}/>
   </CaixaDeDialogo>}
  </main>
 );
}

export { PedidoDaMesa as default };
