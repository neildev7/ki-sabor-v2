import {useEffect,useRef,useState} from 'react';
import api from '../../services/api';

const quantity=m=>(Number(m||0)/1000).toLocaleString('pt-BR',{maximumFractionDigits:3});
const inputQuantity=m=>(Number(m)/1000).toFixed(3).replace(/\.?0+$/,'').replace('.',',')||'0';
const newKey=()=>globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2);

export default function IngredientStock(){
 const [data,setData]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const [ingredient,setIngredient]=useState({name:'',unit:'G',minimum:'0'});
 const [movement,setMovement]=useState({ingredientId:'',kind:'ENTRY',direction:'IN',quantity:'',reason:''});
 const [product,setProduct]=useState(''),[size,setSize]=useState('G'),[lines,setLines]=useState([]);
 const movementKey=useRef(null);
 async function load(){const {data:result}=await api.get('/staff/admin/stock');setData(result);}
 useEffect(()=>{let live=true;api.get('/staff/admin/stock').then(({data:d})=>{if(live)setData(d)}).catch(e=>{if(live)setError(e.message)});return()=>{live=false}},[]);
 async function save(action,message){
  if(busy)return;
  setBusy(true);setError('');setNotice('');
  try{await action();await load();setNotice(message)}catch(e){setError(e.message)}finally{setBusy(false)}
 }
 function selectRecipe(p,s){
  setProduct(p);setSize(s);
  setLines(data.recipes.filter(r=>String(r.product_id)===String(p)&&r.size_code===s&&r.ingredient_id!=null)
   .map(r=>({ingredientId:String(r.ingredient_id),quantity:inputQuantity(r.quantity_milli)})));
 }
 function changeLine(index,field,value){setLines(old=>old.map((l,i)=>i===index?{...l,[field]:value}:l))}
 if(!data)return <section className="gerencia-card"><h3>Estoque de ingredientes</h3>{error?<p role="alert">{error}</p>:<p role="status">Carregando estoque…</p>}</section>;
 return <div className="gerencia-grid">
  {data.incompleteOrders>0&&<p role="status">{data.incompleteOrders} pedido(s) foram criados com alguma ficha ausente. O consumo desses itens não foi calculado.</p>}
  <section className="gerencia-card"><h3>Ingredientes e saldos</h3>
   {data.ingredients.length?data.ingredients.map(i=><div className="gerencia-row" key={i.id}><span><strong>{i.name}</strong><small>{quantity(i.balance_milli)} {i.unit}</small></span>{Number(i.balance_milli)<=Number(i.minimum_milli)&&<strong>Estoque baixo</strong>}</div>):<p>Nenhum ingrediente cadastrado.</p>}
   <form className="gerencia-product-form" onSubmit={e=>{e.preventDefault();save(async()=>{await api.post('/staff/admin/stock/ingredients',ingredient);setIngredient({name:'',unit:'G',minimum:'0'})},'Ingrediente cadastrado.')}}>
    <h4>Novo ingrediente</h4>
    <label>Nome<input required value={ingredient.name} onChange={e=>setIngredient({...ingredient,name:e.target.value})}/></label>
    <label>Unidade base<select value={ingredient.unit} onChange={e=>setIngredient({...ingredient,unit:e.target.value})}><option>G</option><option>ML</option><option>UN</option></select></label>
    <label>Estoque mínimo<input required inputMode="decimal" value={ingredient.minimum} onChange={e=>setIngredient({...ingredient,minimum:e.target.value})}/></label>
    <button className="gerencia-primary" disabled={busy}>Cadastrar</button>
   </form>
  </section>
  <section className="gerencia-card"><h3>Entrada ou ajuste</h3>
   <form className="gerencia-product-form" onChange={()=>{movementKey.current=null}} onSubmit={e=>{e.preventDefault();movementKey.current??=newKey();save(async()=>{await api.post('/staff/admin/stock/movements',{...movement,requestKey:movementKey.current});movementKey.current=null;setMovement({...movement,quantity:'',reason:''})},'Movimentação registrada.')}}>
    <label>Ingrediente<select required value={movement.ingredientId} onChange={e=>setMovement({...movement,ingredientId:e.target.value})}><option value="">Escolha</option>{data.ingredients.map(i=><option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}</select></label>
    <label>Tipo<select value={movement.kind} onChange={e=>setMovement({...movement,kind:e.target.value})}><option value="ENTRY">Entrada</option><option value="ADJUSTMENT">Ajuste</option></select></label>
    {movement.kind==='ADJUSTMENT'&&<label>Direção<select value={movement.direction} onChange={e=>setMovement({...movement,direction:e.target.value})}><option value="IN">Adicionar</option><option value="OUT">Retirar</option></select></label>}
    <label>Quantidade na unidade base<input required inputMode="decimal" value={movement.quantity} onChange={e=>setMovement({...movement,quantity:e.target.value})}/></label>
    <label>Motivo<input required minLength={2} value={movement.reason} onChange={e=>setMovement({...movement,reason:e.target.value})}/></label>
    <button className="gerencia-primary" disabled={busy}>Registrar</button>
   </form>
  </section>
  <section className="gerencia-card"><h3>Ficha técnica</h3><p>Informe os ingredientes de uma unidade inteira no tamanho escolhido. Cada gravação cria uma versão.</p>
   <form className="gerencia-product-form" onSubmit={e=>{e.preventDefault();save(()=>api.post('/staff/admin/stock/recipes',{productId:product,sizeCode:size,lines}),'Nova versão da ficha salva.')}}>
    <label>Produto<select required value={product} onChange={e=>{const p=data.products.find(x=>String(x.id)===e.target.value);selectRecipe(e.target.value,p?.station==='PIZZAIOLO'?size:'G')}}><option value="">Escolha</option>{data.products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    <label>Tamanho<select value={size} onChange={e=>selectRecipe(product,e.target.value)}>{data.sizes.filter(s=>!product||data.products.find(p=>String(p.id)===product)?.station==='PIZZAIOLO'||s.code==='G').map(s=><option key={s.code} value={s.code}>{s.name}</option>)}</select></label>
    {lines.map((line,index)=><div key={index} className="gerencia-form-actions">
     <label>Ingrediente<select required value={line.ingredientId} onChange={e=>changeLine(index,'ingredientId',e.target.value)}><option value="">Escolha</option>{data.ingredients.map(i=><option key={i.id} value={i.id} disabled={lines.some((l,j)=>j!==index&&String(l.ingredientId)===String(i.id))}>{i.name} ({i.unit})</option>)}</select></label>
     <label>Quantidade<input required inputMode="decimal" value={line.quantity} onChange={e=>changeLine(index,'quantity',e.target.value)}/></label>
     <button type="button" onClick={()=>setLines(old=>old.filter((_,i)=>i!==index))}>Retirar linha</button>
    </div>)}
    <div className="gerencia-form-actions"><button type="button" onClick={()=>setLines(old=>[...old,{ingredientId:'',quantity:''}])}>Adicionar ingrediente</button><button className="gerencia-primary" disabled={busy||!product}>Salvar versão</button></div>
   </form>
   <p>Uma versão sem ingredientes registra explicitamente que este produto e tamanho não têm consumo controlado. Pedidos sem ficha não podem ser finalizados.</p>
  </section>
  <section className="gerencia-card"><h3>Últimas movimentações</h3>
   {!data.movements.length?<p>Nenhuma movimentação registrada.</p>:data.movements.map(m=><div key={m.id} className="gerencia-row"><span><strong>{m.name}</strong><small>{m.reason}{m.order_id?' · Pedido #'+m.order_id:''}</small></span><strong>{Number(m.quantity_milli)>0?'+':''}{quantity(m.quantity_milli)} {m.unit}</strong></div>)}
  </section>
  {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 </div>;
}
