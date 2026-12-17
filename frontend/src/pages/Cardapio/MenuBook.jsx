import {terms as termos,productMatch as produtoCorresponde} from '../../lib/menuSearch';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {Brand as Marca,Icon as Icone,OvenLoading as CarregamentoForno} from '../../components/House';
import {illustrativeProductImage as imagemIlustrativaDoProduto} from '../../lib/productImages.js';
import {money as formatarReais} from '../../components/PizzaConfigurator';
import './MenuBook.css';
import {availableSizes as tamanhosDisponiveis,countSlices as contarFatias,isPizza as ehPizza,priceForFlavors as precoDosSabores} from '../../lib/pizzaSizes';

const all='Todas';
const demoNotice='Demonstração local: pedido pelo celular habilitado.';
const categoryOf=produto=>produto.category||'Outros';
const shortName=categoria=>categoria.replace(/^Pizzas (salgadas|doces)$/i,(_,x)=>x[0].toUpperCase()+x.slice(1));

function PrecosDoCardapio({menu,product: produto}) {
 if(!ehPizza(produto))return <strong>{formatarReais(produto.price_cents)}</strong>;
 return (
  <ul className="pizza-price-list" aria-label="Preços por tamanho">
   {tamanhosDisponiveis(menu,[produto]).map(tamanho=><li key={tamanho.code}>
    <strong>{tamanho.name}</strong><span>{contarFatias(tamanho)} fatias</span><b>{formatarReais(precoDosSabores([produto],tamanho,menu.overrides))}</b>
   </li>)}
  </ul>
 );
}

export { PrecosDoCardapio as MenuPrices };

function ProductRow({product: produto,assisted,onSelect: aoSelecionar}){
 const foto=imagemIlustrativaDoProduto(produto);
 return (
  <button type="button" className="menu-item" onClick={()=>aoSelecionar(produto)} aria-haspopup="dialog">
   {foto&&<span className="product-photo"><img src={foto} loading="lazy" decoding="async" alt=""/></span>}
   <span className="menu-description">
    <span className="carta-price"><strong>{produto.name}</strong><b>{formatarReais(produto.price_cents)}</b></span>
    {produto.description&&<span>{produto.description}</span>}
   </span>
   <span className="menu-pick"><Icone name={assisted?'arrow':'plus'}/></span>
  </button>
 );
}

function LivroDoCardapio(
 {menu,tableNumber: numeroMesa,channelLabel,loading: carregando,error: erro,onRetry: aoTentarNovamente,onSelect: aoSelecionar,assisted=false,preview: previa=false,children: filhos}
) {
 const [busca,definirBusca]=useState('');
 const [categoria,definirCategoria]=useState(all);
 const resultsStart=useRef(null);
 const [deep,setDeep]=useState(false);
 useEffect(()=>{
   const anchor=resultsStart.current;
   if(!anchor||typeof IntersectionObserver==='undefined')return;
   const observer=new IntersectionObserver(([entrada])=>setDeep(entrada.boundingClientRect.top < -300),{rootMargin:'300px 0px 0px'});
   observer.observe(anchor);
   return ()=>observer.disconnect();
 },[]);
 const input=useRef(null);
 const categorias=useMemo(()=>[all,...new Set(menu.products.map(categoryOf))],[menu.products]);
 const resultados=useMemo(()=>{
  const consulta=termos(busca);
  const byCategory=new Map();
  let contagem=0;
  for(const p of menu.products){
   const chave=categoryOf(p);
   if(categoria!==all&&categoria!==chave)continue;
   if(!produtoCorresponde(p,consulta))continue;
   if(!byCategory.has(chave))byCategory.set(chave,[]);
   byCategory.get(chave).push(p);
   contagem++;
  }
  return {groups:[...byCategory],count: contagem};
 },[menu.products,categoria,busca]);
 function filtro(update,valor){
  if(resultsStart.current.getBoundingClientRect().top<0) resultsStart.current.scrollIntoView({block:'start'});
  update(valor);
 }
 function selectCategory(cat){
  if(categoria!==cat)definirBusca('');
  filtro(definirCategoria,cat);
 }
 function clear(){
  definirCategoria(all);
  definirBusca('');
  input.current?.focus({preventScroll:true});
 }
 return (
  <div className={previa?'menu-book menu-preview':'menu-book'}>
   {!previa&&<div className="menu-sign">
    <header className="menu-mast">
     <Marca/>
     {channelLabel?<nav aria-label="Forma de atendimento"><Link to="/" className="house-link"><Icone name="back"/>Trocar modalidade</Link></nav>:<nav aria-label="Sua mesa">
      <Link to="/atendimento-mesa" className="house-link"><Icone name="back"/>Mesa {numeroMesa}</Link>
      <Link to="/conta" className="house-link"><Icone name="receipt"/>Ver conta</Link>
     </nav>}
    </header>
   </div>}
   <main id="cardapio">
    <div className="carta-heading">
      {previa?<h2>Cardápio</h2>:<h1>Cardápio</h1>}
      {!previa&&<span>{channelLabel||(assisted?'Pedido com o garçom':'Pedido pelo celular')}</span>}
    </div>
    {menu.operation?.notice&&menu.operation.notice!==demoNotice&&<p className="menu-notice">{menu.operation.notice}</p>}
    <div ref={resultsStart} className="menu-anchor"/>
    <div className="menu-tools">
     <div className="menu-search">
      <Icone name="search"/><input ref={input} type="search" enterKeyHint="search" onKeyDown={e=>{if(e.key==='Enter'){e.currentTarget.blur();resultsStart.current?.scrollIntoView({block:'start'})}}} placeholder="Buscar item ou ingrediente" value={busca} onChange={e=>filtro(definirBusca,e.target.value)} aria-label="Buscar item ou ingrediente"/>
      {busca&&<button type="button" aria-label="Limpar busca" onClick={()=>{filtro(definirBusca,'');input.current.focus({preventScroll:true})}}><Icone name="close"/></button>}
     </div>
     {deep&&<button type="button" className="menu-to-top" aria-label="Voltar ao topo do cardápio" onClick={()=>{
     window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
     document.querySelector('.menu-mast a, .casa-bar a')?.focus({preventScroll:true});
   }}><Icone name="up"/></button>}
     <div className="menu-tabs" role="group" aria-label="Categorias">
      {categorias.map(cat=><button key={cat} type="button" onClick={()=>selectCategory(cat)} aria-pressed={categoria===cat}>{shortName(cat)}</button>)}
     </div>
    </div>
    {erro?<div className="house-error" role="alert">{erro} <button className="house-link" onClick={aoTentarNovamente}>Tentar novamente</button></div>
     :carregando?<CarregamentoForno>Carregando cardápio…</CarregamentoForno>:<>
      <div className={busca?'menu-match':'visually-hidden'} role="status">
       {resultados.count} {resultados.count===1?'opção':'opções'}{busca&&<> para “{busca}”</>}
      </div>
      <div key={categoria} className="menu-results">
       {resultados.groups.map(([nome,produtos])=><section className="menu-section" key={nome}>
        <div className="menu-chapter"><h2>{nome}</h2><span>{produtos.length} {produtos.length===1?'opção':'opções'}</span></div>
        {produtos.some(ehPizza)&&<p className="menu-recipe">Preços da pizza grande. Toque no sabor para ver os três tamanhos.</p>}
        {nome==='Pizzas salgadas'&&<p className="menu-recipe">Inclui molho, orégano e azeitona.</p>}
        <div className="menu-rows">
         {produtos.map(produto=><ProductRow key={produto.id} product={produto} assisted={assisted} onSelect={aoSelecionar}/>)}
        </div>
       </section>)}
      </div>
      {!resultados.count&&<div className="menu-empty"><h2>Nenhum item encontrado</h2>
       <p>Tente outro nome ou escolha outra categoria.</p>
       <button className="house-action" onClick={clear}>Limpar filtros</button>
      </div>}
      <p className="menu-notice">{menu.operation?.notice===demoNotice&&'Cardápio de demonstração. '}Em caso de restrições alimentares, consulte a equipe.</p>
     </>}
   </main>
   {filhos}
  </div>
 );
}

export { LivroDoCardapio as MenuBook };
