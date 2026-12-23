import {terms as termos,productMatch as produtoCorresponde} from '../lib/menuSearch';
import {useEffect, useMemo, useRef, useState} from 'react';
import {illustrativeProductImage as imagemIlustrativaDoProduto, illustrativeOnly as apenasIlustrativa, illustrativeProductAlt as textoDaImagemIlustrativa} from '../lib/productImages.js';
import './PizzaConfigurator.css';
import './PizzaServiceTiming.css';

const formatarReais = (valor) => (Number(valor || 0) / 100).toLocaleString('pt-BR', {style:'currency', currency:'BRL'});
export { formatarReais as money };
import {isPizza as ehPizza,countSlices as contarFatias,distributeSlices as distribuirFatias,sizeRule as regraDoTamanho,priceForFlavors as precoDosSabores,availableSizes as tamanhosDisponiveis} from '../lib/pizzaSizes.js';
export {distribuirFatias as distributeSlices,regraDoTamanho as sizeRule,precoDosSabores as priceForFlavors};
import './PizzaSizes.css';

// O cardápio e o caixa compartilham o configurador. O servidor recalcula o valor.
function ConfiguradorDePizza(
  {product: produto,menu,onAdd,onClose: aoFechar,mode='customer',allowTiming=true}
) {
  const scrollArea=useRef(null);
  const reveal=selector=>requestAnimationFrame(()=>{
    const area=scrollArea.current;
    if(!area||mode!=='customer')return;
    const secao=area.querySelector(selector);
    if(!secao)return;
    const rect=secao.getBoundingClientRect(),box=area.getBoundingClientRect();
    if(rect.top>=box.top&&rect.bottom<=box.bottom)return;
    area.scrollTo({top:area.scrollTop+rect.top-box.top-10,behavior:window.matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
  });
  const [partes,setParts]=useState(1);
  const [ids,setIds]=useState(()=>[Number(produto.id)]);
  const [codigoTamanho,setSizeCode]=useState('');
  const [fatias,setSlices]=useState([]);
  const [borderEnabled,setBorderEnabled]=useState(false);
  const [bordaId,setCrustId]=useState('');
  const [quantidade,setQuantity]=useState(1);
  const [momentoDeServir,setServiceTiming]=useState('NOW');
  const [observacoes,setNotes]=useState('');
  const [expandedNotes,setExpandedNotes]=useState(false);
  const [busca,definirBusca]=useState('');
  useEffect(()=>{setParts(1);setIds([Number(produto.id)]);setSizeCode('');setSlices([]);setBorderEnabled(false);setCrustId('');setQuantity(1);setServiceTiming('NOW');setNotes('');setExpandedNotes(false);definirBusca('');},[produto.id]);
  const foto=imagemIlustrativaDoProduto(produto);
  const pizza=ehPizza(produto);
  const canMix=pizza&&!!Number(produto.half_half_enabled);
  const showServiceTiming=allowTiming&&mode!=='cashier'&&produto.station==='CASHIER';
  const sabores=ids.map(id=>menu.products.find(p=>Number(p.id)===Number(id))).filter(Boolean);
  const eligible=menu.products.filter(p=>p.half_half_enabled && p.kind===produto.kind && p.station===produto.station && p.category!=='Bebidas');
  const tamanhos=tamanhosDisponiveis(menu,sabores);
  const activeSize=tamanhos.find(s=>s.code===codigoTamanho)||tamanhos[0];
  const sliceTotal=contarFatias(activeSize);
  const portions=useMemo(()=>fatias.length===partes&&fatias.reduce((a,b)=>a+b,0)===sliceTotal?fatias:distribuirFatias(sliceTotal,partes),[fatias,partes,sliceTotal]);
  const borda=borderEnabled?menu.crusts.find(b=>String(b.id)===String(bordaId)):null;
  const unidade=precoDosSabores(sabores,activeSize,menu.overrides,borda);
  const pronto=ids.length===partes&&sabores.length===partes&&!!activeSize&&portions.length===partes&&portions.every(v=>v>0)&&portions.reduce((a,b)=>a+b,0)===sliceTotal&&(!borderEnabled||!!borda);
  function chooseParts(n) {if(n>1)reveal('.pc-flavor-panel');setParts(n);setIds(anterior=>anterior.slice(0,n));setSlices(distribuirFatias(sliceTotal,n));definirBusca('');}
  function chooseFlavor(index,id) {
    const proximo=[...ids];proximo[index]=Number(id);
    setIds(proximo.slice(0,index+1));definirBusca('');
    reveal(index+1===partes?'.pc-slice-layout':'.pc-flavor-picker');
  }
  function adjust(index,delta) {
    const proximo=[...portions];const other=delta>0?proximo.findIndex((v,i)=>i!==index&&v>1):-1;
    if(delta>0&&other!==-1){proximo[index]++;proximo[other]--;setSlices(proximo);}
    if(delta<0&&proximo[index]>1){const recipient=proximo.findIndex((v,i)=>i!==index);if(recipient!==-1){proximo[index]--;proximo[recipient]++;setSlices(proximo);}}
  }
  function add(){if(!pronto)return;onAdd({
    key:crypto.randomUUID(),id:crypto.randomUUID(),flavorIds:ids.slice(),flavorNames:sabores.map(f=>f.name),
    sliceCounts:portions.slice(),sizeCode:activeSize.code,sizeName:pizza?activeSize.name:'Unidade',isPizza:pizza,isDrink:showServiceTiming,
    quantity: quantidade,notes:observacoes.trim(),crustId:borda?.id||null,crustName:borda?.name||null,
    crustCents:Number(borda?.price_cents||0),unitEstimateCents:unidade,estimateCents:unidade*quantidade,serviceTiming:showServiceTiming?momentoDeServir:'WITH_PIZZA',
  });}
  const consulta=termos(busca);
  const matches=eligible.filter(p=>activeSize&&!ids.includes(Number(p.id))&&regraDoTamanho(p.id,activeSize,menu.overrides).available&&precoDosSabores([p],activeSize,menu.overrides)>0&&produtoCorresponde(p,consulta));
  return (
    <div className={`pc-configurator pc-${mode}`}>
      <div className="pc-top">
        {aoFechar&&<button type="button" className="pc-close" onClick={aoFechar} aria-label="Fechar personalização">×</button>}
        {foto&&<div className="pc-top-photo"><img alt={apenasIlustrativa(produto)?textoDaImagemIlustrativa(produto):produto.name} src={foto}/></div>}
        <div className="pc-top-copy"><div className={apenasIlustrativa(produto)?'pc-eyebrow example':'pc-eyebrow'}>{produto.category||'Personalize seu pedido'}{apenasIlustrativa(produto)&&' · Imagem ilustrativa'}</div><h2>{produto.name}</h2><p>{produto.description||'Escolha como deseja receber este item.'}</p>{!pizza&&<span>{formatarReais(produto.price_cents)}</span>}</div>
      </div>
      <div className="pc-scroll" ref={scrollArea}>
        {pizza&&<section className="pc-section">
          <div className="pc-section-head"><span className="pc-number">01</span><h3>Escolha o tamanho</h3></div>
          <div className="pizza-formats" role="group" aria-label="Tamanho da pizza">
           {tamanhos.map(tamanho=>{
             const selecionado=activeSize?.code===tamanho.code;
             return (
               <button type="button" key={tamanho.code} aria-pressed={selecionado}
                 onClick={()=>{if(!selecionado){setSizeCode(tamanho.code);setSlices(distribuirFatias(contarFatias(tamanho),partes))}}}>
                 <span className="format-radio" aria-hidden="true"/>
                 <strong>{tamanho.name}</strong>
                 <span>{contarFatias(tamanho)} fatias</span>
                 <b>{formatarReais(precoDosSabores(sabores,tamanho,menu.overrides))}</b>
               </button>
             );
           })}
          </div>
          {!tamanhos.length&&<p className="pc-help-error">Não há tamanho disponível para estes sabores.</p>}
        </section>}
        {canMix&&<section className="pc-section"><div className="pc-section-head"><span className="pc-number">02</span><div><h3>Como você quer os sabores?</h3><p>Você paga pelo sabor mais caro.</p></div></div>
          <div className="pc-parts" role="group" aria-label="Número de sabores">{[1,2,3,4].map(n=><button key={n} type="button" aria-label={n===2?'2 sabores, meio a meio':n+' '+(n===1?'sabor':'sabores')} aria-pressed={partes===n} disabled={n>sliceTotal} className={partes===n?'active':''} onClick={()=>chooseParts(n)}><strong>{n}</strong><span>{n===1?'Sabor':n===2?'Meio a meio':'Sabores'}</span></button>)}</div>
          {partes>1&&<div className="pc-flavor-panel"><div className="pc-flavor-panel-head"><strong>Defina os sabores</strong><span>{ids.length} de {partes} escolhidos</span></div>
            <div className="pc-selected-flavors">{Array.from({length:partes},(_,i)=>{
              const f=sabores[i];return <div className="pc-selected-row" key={i}><span className="pc-flavor-order">{i+1}</span><strong>{f?.name||'Escolha um sabor abaixo'}</strong>{i>0&&f&&<button type="button" onClick={()=>{setIds(anterior=>anterior.slice(0,i));setSlices(distribuirFatias(sliceTotal,partes));}} aria-label={`Trocar ${f.name}`}>Trocar</button>}</div>;
            })}</div>
            {ids.length<partes&&<div className="pc-flavor-picker"><label htmlFor="pc-flavor-search">Adicionar o {ids.length+1}º sabor</label><input id="pc-flavor-search" type="search" enterKeyHint="search" onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}} value={busca} onChange={e=>definirBusca(e.target.value)} placeholder="Buscar sabor ou ingrediente" autoComplete="off"/><div className="pc-flavor-results">{matches.map(p=><button type="button" key={p.id} onClick={()=>chooseFlavor(ids.length,p.id)}><span><strong>{p.name}</strong><small>{p.description||'Pizza'}</small></span><b>{formatarReais(precoDosSabores([p],activeSize,menu.overrides))}</b></button>)}{!matches.length&&<p>Nenhum sabor compatível encontrado.</p>}</div></div>}
            {ids.length===partes&&<div className="pc-slice-layout"><div className="pc-slice-title"><strong>Quantas fatias de cada sabor?</strong><small>{sliceTotal} fatias no total</small></div>{sabores.map((f,i)=><div className="pc-slice-row" key={f.id}><span>{f.name}</span><div className="pc-stepper"><button type="button" onClick={()=>adjust(i,-1)} disabled={portions[i]<=1} aria-label={`Diminuir fatias de ${f.name}`}>−</button><strong>{portions[i]}</strong><button type="button" onClick={()=>adjust(i,1)} disabled={!portions.some((v,j)=>j!==i&&v>1)} aria-label={`Aumentar fatias de ${f.name}`}>+</button></div></div>)}<p className="pc-slice-note">Total: {portions.reduce((a,b)=>a+b,0)} de {sliceTotal} fatias. A distribuição vai aparecer na cozinha.</p></div>}
          </div>}
        </section>}
        {menu.crusts.length>0&&pizza&&<section className="pc-section"><div className="pc-section-head"><span className="pc-number">03</span><div><h3>Quer borda recheada?</h3></div></div><div className="pc-options"><button type="button" aria-pressed={!borderEnabled} className={`pc-choice ${!borderEnabled?'selected':''}`} onClick={()=>{setBorderEnabled(false);setCrustId('');}}><strong>Sem borda</strong><small>Sem custo extra</small></button><button type="button" aria-pressed={borderEnabled} className={`pc-choice ${borderEnabled?'selected':''}`} onClick={()=>{setBorderEnabled(true);reveal('.pc-crust-choices')}}><strong>Com borda</strong><small>Escolher recheio</small></button></div>
          {borderEnabled&&<div className="pc-crust-choices"><label htmlFor="pc-crust-select">Recheio da borda</label><select id="pc-crust-select" value={bordaId} onChange={e=>setCrustId(e.target.value)}><option value="">Selecione o recheio</option>{menu.crusts.map(b=><option value={b.id} key={b.id}>{b.name} · + {formatarReais(b.price_cents)}</option>)}</select></div>}
        </section>}
        <section className="pc-section pc-final-options">{(pizza||tamanhos.length>1)&&<div className="pc-section-head"><span className="pc-number">{pizza?(menu.crusts.length?'04':'03'):(tamanhos.length===1?'01':'02')}</span><div><h3>{pizza?'Quantidade e observações':'Quantidade e entrega'}</h3></div></div>}<div className="pc-quantity-line"><span>Quantidade</span><div className="pc-stepper"><button type="button" onClick={()=>setQuantity(q=>Math.max(1,q-1))} disabled={quantidade===1} aria-label="Diminuir quantidade">−</button><strong>{quantidade}</strong><button type="button" onClick={()=>setQuantity(q=>Math.min(20,q+1))} disabled={quantidade===20} aria-label="Aumentar quantidade">+</button></div></div>{showServiceTiming&&<fieldset className="pc-service-timing"><legend>Quando servir a bebida?</legend><div><button type="button" className={momentoDeServir==='NOW'?'selected':''} aria-pressed={momentoDeServir==='NOW'} onClick={()=>setServiceTiming('NOW')}><strong>Levar agora</strong></button><button type="button" className={momentoDeServir==='WITH_PIZZA'?'selected':''} aria-pressed={momentoDeServir==='WITH_PIZZA'} onClick={()=>setServiceTiming('WITH_PIZZA')}><strong>Junto com a pizza</strong></button></div></fieldset>}<button type="button" className="pc-optional-toggle" onClick={()=>{if(!expandedNotes)reveal('textarea');setExpandedNotes(x=>!x)}} aria-expanded={expandedNotes}>{expandedNotes?'Ocultar observação':'Adicionar observação'}</button>{expandedNotes&&<textarea value={observacoes} maxLength={300} rows={3} onChange={e=>setNotes(e.target.value)} aria-label="Observação" placeholder={pizza?'Ex. Sem cebola':'Ex. Dois copos'}/>}</section>
      </div>
      <footer className="pc-sticky-total"><div><small>{pronto?(pizza?`${quantidade}× ${activeSize?.name} · ${sliceTotal} fatias`:`${quantidade} unidade${quantidade===1?'':'s'}`):(ids.length<partes?`Falta escolher ${partes-ids.length} ${partes-ids.length===1?'sabor':'sabores'}`:borderEnabled&&!borda?'Escolha o recheio':pizza?'Confira o tamanho':'Escolha a apresentação')}</small><strong key={unidade*quantidade} className="cart-count" aria-live="polite">{formatarReais(unidade*quantidade)}</strong></div><button type="button" disabled={!pronto} onClick={add}>{mode==='cashier'||mode==='table'?'Adicionar item':'Adicionar ao pedido'} <span aria-hidden="true">→</span></button></footer>
    </div>
  );
}

export { ConfiguradorDePizza as default };
