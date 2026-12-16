import {terms,productMatch} from '../../lib/menuSearch';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {Brand,Icon,OvenLoading} from '../../components/House';
import {illustrativeProductImage} from '../../lib/productImages.js';
import {money} from '../../components/PizzaConfigurator';
import './MenuBook.css';
import {availableSizes,countSlices,isPizza,priceForFlavors} from '../../lib/pizzaSizes';

const all='Todas';
const demoNotice='Demonstração local: pedido pelo celular habilitado.';
const categoryOf=product=>product.category||'Outros';
const shortName=category=>category.replace(/^Pizzas (salgadas|doces)$/i,(_,x)=>x[0].toUpperCase()+x.slice(1));

export function MenuPrices({menu,product}){
 if(!isPizza(product))return <strong>{money(product.price_cents)}</strong>;
 return <ul className="pizza-price-list" aria-label="Preços por tamanho">
  {availableSizes(menu,[product]).map(size=><li key={size.code}>
   <strong>{size.name}</strong><span>{countSlices(size)} fatias</span><b>{money(priceForFlavors([product],size,menu.overrides))}</b>
  </li>)}
 </ul>;
}

function ProductRow({product,assisted,onSelect}){
 const photo=illustrativeProductImage(product);
 return <button type="button" className="menu-item" onClick={()=>onSelect(product)} aria-haspopup="dialog">
  {photo&&<span className="product-photo"><img src={photo} loading="lazy" decoding="async" alt=""/></span>}
  <span className="menu-description">
   <span className="carta-price"><strong>{product.name}</strong><b>{money(product.price_cents)}</b></span>
   {product.description&&<span>{product.description}</span>}
  </span>
  <span className="menu-pick"><Icon name={assisted?'arrow':'plus'}/></span>
 </button>;
}

export function MenuBook({menu,tableNumber,channelLabel,loading,error,onRetry,onSelect,assisted=false,preview=false,children}){
 const [search,setSearch]=useState('');
 const [category,setCategory]=useState(all);
 const resultsStart=useRef(null);
 const [deep,setDeep]=useState(false);
 useEffect(()=>{
   const anchor=resultsStart.current;
   if(!anchor||typeof IntersectionObserver==='undefined')return;
   const observer=new IntersectionObserver(([entry])=>setDeep(entry.boundingClientRect.top < -300),{rootMargin:'300px 0px 0px'});
   observer.observe(anchor);
   return ()=>observer.disconnect();
 },[]);
 const input=useRef(null);
 const categories=useMemo(()=>[all,...new Set(menu.products.map(categoryOf))],[menu.products]);
 const results=useMemo(()=>{
  const query=terms(search);
  const byCategory=new Map();
  let count=0;
  for(const p of menu.products){
   const key=categoryOf(p);
   if(category!==all&&category!==key)continue;
   if(!productMatch(p,query))continue;
   if(!byCategory.has(key))byCategory.set(key,[]);
   byCategory.get(key).push(p);
   count++;
  }
  return {groups:[...byCategory],count};
 },[menu.products,category,search]);
 function filter(update,value){
  if(resultsStart.current.getBoundingClientRect().top<0) resultsStart.current.scrollIntoView({block:'start'});
  update(value);
 }
 function selectCategory(cat){
  if(category!==cat)setSearch('');
  filter(setCategory,cat);
 }
 function clear(){
  setCategory(all);
  setSearch('');
  input.current?.focus({preventScroll:true});
 }
 return <div className={preview?'menu-book menu-preview':'menu-book'}>
  {!preview&&<div className="menu-sign">
   <header className="menu-mast">
    <Brand/>
    {channelLabel?<nav aria-label="Forma de atendimento"><Link to="/" className="house-link"><Icon name="back"/>Trocar modalidade</Link></nav>:<nav aria-label="Sua mesa">
     <Link to="/atendimento-mesa" className="house-link"><Icon name="back"/>Mesa {tableNumber}</Link>
     <Link to="/conta" className="house-link"><Icon name="receipt"/>Ver conta</Link>
    </nav>}
   </header>
  </div>}
  <main id="cardapio">
   <div className="carta-heading">
     {preview?<h2>Cardápio</h2>:<h1>Cardápio</h1>}
     {!preview&&<span>{channelLabel||(assisted?'Pedido com o garçom':'Pedido pelo celular')}</span>}
   </div>
   {menu.operation?.notice&&menu.operation.notice!==demoNotice&&<p className="menu-notice">{menu.operation.notice}</p>}
   <div ref={resultsStart} className="menu-anchor"/>
   <div className="menu-tools">
    <div className="menu-search">
     <Icon name="search"/><input ref={input} type="search" enterKeyHint="search" onKeyDown={e=>{if(e.key==='Enter'){e.currentTarget.blur();resultsStart.current?.scrollIntoView({block:'start'})}}} placeholder="Buscar item ou ingrediente" value={search} onChange={e=>filter(setSearch,e.target.value)} aria-label="Buscar item ou ingrediente"/>
     {search&&<button type="button" aria-label="Limpar busca" onClick={()=>{filter(setSearch,'');input.current.focus({preventScroll:true})}}><Icon name="close"/></button>}
    </div>
    {deep&&<button type="button" className="menu-to-top" aria-label="Voltar ao topo do cardápio" onClick={()=>{
    window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
    document.querySelector('.menu-mast a, .casa-bar a')?.focus({preventScroll:true});
  }}><Icon name="up"/></button>}
    <div className="menu-tabs" role="group" aria-label="Categorias">
     {categories.map(cat=><button key={cat} type="button" onClick={()=>selectCategory(cat)} aria-pressed={category===cat}>{shortName(cat)}</button>)}
    </div>
   </div>
   {error?<div className="house-error" role="alert">{error} <button className="house-link" onClick={onRetry}>Tentar novamente</button></div>
    :loading?<OvenLoading>Carregando cardápio…</OvenLoading>:<>
     <div className={search?'menu-match':'visually-hidden'} role="status">
      {results.count} {results.count===1?'opção':'opções'}{search&&<> para “{search}”</>}
     </div>
     <div key={category} className="menu-results">
      {results.groups.map(([name,products])=><section className="menu-section" key={name}>
       <div className="menu-chapter"><h2>{name}</h2><span>{products.length} {products.length===1?'opção':'opções'}</span></div>
       {products.some(isPizza)&&<p className="menu-recipe">Preços da pizza grande. Toque no sabor para ver os três tamanhos.</p>}
       {name==='Pizzas salgadas'&&<p className="menu-recipe">Inclui molho, orégano e azeitona.</p>}
       <div className="menu-rows">
        {products.map(product=><ProductRow key={product.id} product={product} assisted={assisted} onSelect={onSelect}/>)}
       </div>
      </section>)}
     </div>
     {!results.count&&<div className="menu-empty"><h2>Nenhum item encontrado</h2>
      <p>Tente outro nome ou escolha outra categoria.</p>
      <button className="house-action" onClick={clear}>Limpar filtros</button>
     </div>}
     <p className="menu-notice">{menu.operation?.notice===demoNotice&&'Cardápio de demonstração. '}Em caso de restrições alimentares, consulte a equipe.</p>
    </>}
  </main>
  {children}
 </div>;
}
