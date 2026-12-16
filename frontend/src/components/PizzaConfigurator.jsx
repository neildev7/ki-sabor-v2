import {terms,productMatch} from '../lib/menuSearch';
import {useEffect, useMemo, useRef, useState} from 'react';
import {illustrativeProductImage, illustrativeOnly, illustrativeProductAlt} from '../lib/productImages.js';
import './PizzaConfigurator.css';
import './PizzaServiceTiming.css';

export const money = (value) => (Number(value || 0) / 100).toLocaleString('pt-BR', {style:'currency', currency:'BRL'});
import {isPizza,countSlices,distributeSlices,sizeRule,priceForFlavors,availableSizes} from '../lib/pizzaSizes.js';
export {distributeSlices,sizeRule,priceForFlavors};
import './PizzaSizes.css';

/** Compartilhado entre cardápio do cliente e atendimento do caixa; servidor recalcula o valor. */
export default function PizzaConfigurator({product,menu,onAdd,onClose,mode='customer',allowTiming=true}) {
  const scrollArea=useRef(null);
  const reveal=selector=>requestAnimationFrame(()=>{
    const area=scrollArea.current;
    if(!area||mode!=='customer')return;
    const section=area.querySelector(selector);
    if(!section)return;
    const rect=section.getBoundingClientRect(),box=area.getBoundingClientRect();
    if(rect.top>=box.top&&rect.bottom<=box.bottom)return;
    area.scrollTo({top:area.scrollTop+rect.top-box.top-10,behavior:window.matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
  });
  const [parts,setParts]=useState(1);
  const [ids,setIds]=useState(()=>[Number(product.id)]);
  const [sizeCode,setSizeCode]=useState('');
  const [slices,setSlices]=useState([]);
  const [borderEnabled,setBorderEnabled]=useState(false);
  const [crustId,setCrustId]=useState('');
  const [quantity,setQuantity]=useState(1);
  const [serviceTiming,setServiceTiming]=useState('NOW');
  const [notes,setNotes]=useState('');
  const [expandedNotes,setExpandedNotes]=useState(false);
  const [search,setSearch]=useState('');
  useEffect(()=>{setParts(1);setIds([Number(product.id)]);setSizeCode('');setSlices([]);setBorderEnabled(false);setCrustId('');setQuantity(1);setServiceTiming('NOW');setNotes('');setExpandedNotes(false);setSearch('');},[product.id]);
  const photo=illustrativeProductImage(product);
  const pizza=isPizza(product);
  const canMix=pizza&&!!Number(product.half_half_enabled);
  const showServiceTiming=allowTiming&&mode!=='cashier'&&product.station==='BAR';
  const flavors=ids.map(id=>menu.products.find(p=>Number(p.id)===Number(id))).filter(Boolean);
  const eligible=menu.products.filter(p=>p.half_half_enabled && p.kind===product.kind && p.station===product.station && p.category!=='Bebidas');
  const sizes=availableSizes(menu,flavors);
  const activeSize=sizes.find(s=>s.code===sizeCode)||sizes[0];
  const sliceTotal=countSlices(activeSize);
  const portions=useMemo(()=>slices.length===parts&&slices.reduce((a,b)=>a+b,0)===sliceTotal?slices:distributeSlices(sliceTotal,parts),[slices,parts,sliceTotal]);
  const crust=borderEnabled?menu.crusts.find(b=>String(b.id)===String(crustId)):null;
  const unit=priceForFlavors(flavors,activeSize,menu.overrides,crust);
  const ready=ids.length===parts&&flavors.length===parts&&!!activeSize&&portions.length===parts&&portions.every(v=>v>0)&&portions.reduce((a,b)=>a+b,0)===sliceTotal&&(!borderEnabled||!!crust);
  function chooseParts(n) {if(n>1)reveal('.pc-flavor-panel');setParts(n);setIds(old=>old.slice(0,n));setSlices(distributeSlices(sliceTotal,n));setSearch('');}
  function chooseFlavor(index,id) {
    const next=[...ids];next[index]=Number(id);
    setIds(next.slice(0,index+1));setSearch('');
    reveal(index+1===parts?'.pc-slice-layout':'.pc-flavor-picker');
  }
  function adjust(index,delta) {
    const next=[...portions];const other=delta>0?next.findIndex((v,i)=>i!==index&&v>1):-1;
    if(delta>0&&other!==-1){next[index]++;next[other]--;setSlices(next);}
    if(delta<0&&next[index]>1){const recipient=next.findIndex((v,i)=>i!==index);if(recipient!==-1){next[index]--;next[recipient]++;setSlices(next);}}
  }
  function add(){if(!ready)return;onAdd({
    key:crypto.randomUUID(),id:crypto.randomUUID(),flavorIds:ids.slice(),flavorNames:flavors.map(f=>f.name),
    sliceCounts:portions.slice(),sizeCode:activeSize.code,sizeName:pizza?activeSize.name:'Unidade',isPizza:pizza,isDrink:showServiceTiming,
    quantity,notes:notes.trim(),crustId:crust?.id||null,crustName:crust?.name||null,
    crustCents:Number(crust?.price_cents||0),unitEstimateCents:unit,estimateCents:unit*quantity,serviceTiming:showServiceTiming?serviceTiming:'WITH_PIZZA',
  });}
  const query=terms(search);
  const matches=eligible.filter(p=>activeSize&&!ids.includes(Number(p.id))&&sizeRule(p.id,activeSize,menu.overrides).available&&priceForFlavors([p],activeSize,menu.overrides)>0&&productMatch(p,query));
  return <div className={`pc-configurator pc-${mode}`}>
    <div className="pc-top">
      {onClose&&<button type="button" className="pc-close" onClick={onClose} aria-label="Fechar personalização">×</button>}
      {photo&&<div className="pc-top-photo"><img alt={illustrativeOnly(product)?illustrativeProductAlt(product):product.name} src={photo}/></div>}
      <div className="pc-top-copy"><div className={illustrativeOnly(product)?'pc-eyebrow example':'pc-eyebrow'}>{product.category||'Personalize seu pedido'}{illustrativeOnly(product)&&' · Imagem ilustrativa'}</div><h2>{product.name}</h2><p>{product.description||'Escolha como deseja receber este item.'}</p>{!pizza&&<span>{money(product.price_cents)}</span>}</div>
    </div>
    <div className="pc-scroll" ref={scrollArea}>
      {pizza&&<section className="pc-section">
        <div className="pc-section-head"><span className="pc-number">01</span><h3>Escolha o tamanho</h3></div>
        <div className="pizza-formats" role="group" aria-label="Tamanho da pizza">
         {sizes.map(size=>{
           const selected=activeSize?.code===size.code;
           return <button type="button" key={size.code} aria-pressed={selected}
             onClick={()=>{if(!selected){setSizeCode(size.code);setSlices(distributeSlices(countSlices(size),parts))}}}>
             <span className="format-radio" aria-hidden="true"/>
             <strong>{size.name}</strong>
             <span>{countSlices(size)} fatias</span>
             <b>{money(priceForFlavors(flavors,size,menu.overrides))}</b>
           </button>;
         })}
        </div>
        {!sizes.length&&<p className="pc-help-error">Não há tamanho disponível para estes sabores.</p>}
      </section>}
      {canMix&&<section className="pc-section"><div className="pc-section-head"><span className="pc-number">02</span><div><h3>Como você quer os sabores?</h3><p>Você paga pelo sabor mais caro.</p></div></div>
        <div className="pc-parts" role="group" aria-label="Número de sabores">{[1,2,3,4].map(n=><button key={n} type="button" aria-label={n===2?'2 sabores, meio a meio':n+' '+(n===1?'sabor':'sabores')} aria-pressed={parts===n} disabled={n>sliceTotal} className={parts===n?'active':''} onClick={()=>chooseParts(n)}><strong>{n}</strong><span>{n===1?'Sabor':n===2?'Meio a meio':'Sabores'}</span></button>)}</div>
        {parts>1&&<div className="pc-flavor-panel"><div className="pc-flavor-panel-head"><strong>Defina os sabores</strong><span>{ids.length} de {parts} escolhidos</span></div>
          <div className="pc-selected-flavors">{Array.from({length:parts},(_,i)=>{
            const f=flavors[i];return <div className="pc-selected-row" key={i}><span className="pc-flavor-order">{i+1}</span><strong>{f?.name||'Escolha um sabor abaixo'}</strong>{i>0&&f&&<button type="button" onClick={()=>{setIds(old=>old.slice(0,i));setSlices(distributeSlices(sliceTotal,parts));}} aria-label={`Trocar ${f.name}`}>Trocar</button>}</div>;
          })}</div>
          {ids.length<parts&&<div className="pc-flavor-picker"><label htmlFor="pc-flavor-search">Adicionar o {ids.length+1}º sabor</label><input id="pc-flavor-search" type="search" enterKeyHint="search" onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}} value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar sabor ou ingrediente" autoComplete="off"/><div className="pc-flavor-results">{matches.map(p=><button type="button" key={p.id} onClick={()=>chooseFlavor(ids.length,p.id)}><span><strong>{p.name}</strong><small>{p.description||'Pizza'}</small></span><b>{money(priceForFlavors([p],activeSize,menu.overrides))}</b></button>)}{!matches.length&&<p>Nenhum sabor compatível encontrado.</p>}</div></div>}
          {ids.length===parts&&<div className="pc-slice-layout"><div className="pc-slice-title"><strong>Quantas fatias de cada sabor?</strong><small>{sliceTotal} fatias no total</small></div>{flavors.map((f,i)=><div className="pc-slice-row" key={f.id}><span>{f.name}</span><div className="pc-stepper"><button type="button" onClick={()=>adjust(i,-1)} disabled={portions[i]<=1} aria-label={`Diminuir fatias de ${f.name}`}>−</button><strong>{portions[i]}</strong><button type="button" onClick={()=>adjust(i,1)} disabled={!portions.some((v,j)=>j!==i&&v>1)} aria-label={`Aumentar fatias de ${f.name}`}>+</button></div></div>)}<p className="pc-slice-note">Total: {portions.reduce((a,b)=>a+b,0)} de {sliceTotal} fatias. A distribuição vai aparecer na cozinha.</p></div>}
        </div>}
      </section>}
      {menu.crusts.length>0&&pizza&&<section className="pc-section"><div className="pc-section-head"><span className="pc-number">03</span><div><h3>Quer borda recheada?</h3></div></div><div className="pc-options"><button type="button" aria-pressed={!borderEnabled} className={`pc-choice ${!borderEnabled?'selected':''}`} onClick={()=>{setBorderEnabled(false);setCrustId('');}}><strong>Sem borda</strong><small>Sem custo extra</small></button><button type="button" aria-pressed={borderEnabled} className={`pc-choice ${borderEnabled?'selected':''}`} onClick={()=>{setBorderEnabled(true);reveal('.pc-crust-choices')}}><strong>Com borda</strong><small>Escolher recheio</small></button></div>
        {borderEnabled&&<div className="pc-crust-choices"><label htmlFor="pc-crust-select">Recheio da borda</label><select id="pc-crust-select" value={crustId} onChange={e=>setCrustId(e.target.value)}><option value="">Selecione o recheio</option>{menu.crusts.map(b=><option value={b.id} key={b.id}>{b.name} · + {money(b.price_cents)}</option>)}</select></div>}
      </section>}
      <section className="pc-section pc-final-options">{(pizza||sizes.length>1)&&<div className="pc-section-head"><span className="pc-number">{pizza?(menu.crusts.length?'04':'03'):(sizes.length===1?'01':'02')}</span><div><h3>{pizza?'Quantidade e observações':'Quantidade e entrega'}</h3></div></div>}<div className="pc-quantity-line"><span>Quantidade</span><div className="pc-stepper"><button type="button" onClick={()=>setQuantity(q=>Math.max(1,q-1))} disabled={quantity===1} aria-label="Diminuir quantidade">−</button><strong>{quantity}</strong><button type="button" onClick={()=>setQuantity(q=>Math.min(20,q+1))} disabled={quantity===20} aria-label="Aumentar quantidade">+</button></div></div>{showServiceTiming&&<fieldset className="pc-service-timing"><legend>Quando servir a bebida?</legend><div><button type="button" className={serviceTiming==='NOW'?'selected':''} aria-pressed={serviceTiming==='NOW'} onClick={()=>setServiceTiming('NOW')}><strong>Levar agora</strong></button><button type="button" className={serviceTiming==='WITH_PIZZA'?'selected':''} aria-pressed={serviceTiming==='WITH_PIZZA'} onClick={()=>setServiceTiming('WITH_PIZZA')}><strong>Junto com a pizza</strong></button></div></fieldset>}<button type="button" className="pc-optional-toggle" onClick={()=>{if(!expandedNotes)reveal('textarea');setExpandedNotes(x=>!x)}} aria-expanded={expandedNotes}>{expandedNotes?'Ocultar observação':'Adicionar observação'}</button>{expandedNotes&&<textarea value={notes} maxLength={300} rows={3} onChange={e=>setNotes(e.target.value)} aria-label="Observação" placeholder={pizza?'Ex. Sem cebola':'Ex. Dois copos'}/>}</section>
    </div>
    <footer className="pc-sticky-total"><div><small>{ready?(pizza?`${quantity}× ${activeSize?.name} · ${sliceTotal} fatias`:`${quantity} unidade${quantity===1?'':'s'}`):(ids.length<parts?`Falta escolher ${parts-ids.length} ${parts-ids.length===1?'sabor':'sabores'}`:borderEnabled&&!crust?'Escolha o recheio':pizza?'Confira o tamanho':'Escolha a apresentação')}</small><strong key={unit*quantity} className="cart-count" aria-live="polite">{money(unit*quantity)}</strong></div><button type="button" disabled={!ready} onClick={add}>{mode==='cashier'||mode==='table'?'Adicionar item':'Adicionar ao pedido'} <span aria-hidden="true">→</span></button></footer>
  </div>;
}
