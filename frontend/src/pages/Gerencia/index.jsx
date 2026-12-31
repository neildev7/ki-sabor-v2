import {terms as termos,productMatch as produtoCorresponde} from '../../lib/menuSearch';
import {OvenLoading as CarregamentoForno} from '../../components/House';
import PlacasDeMesa from './TablePrint';
import IngredientStock from './IngredientStock';
import Loyalty from './Loyalty';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import SimulacaoEntregas from '../SimulacaoEntregas';
import api from '../../services/api';
import { parseMoneyToCents as converterReaisEmCentavos } from '../../lib/money.js';
import './Gerencia.css';
import './GerenciaV9.css';
import { Ico } from '../../components/AdminShell';
import { illustrativeProductImage as imagemIlustrativaDoProduto, illustrativeOnly as apenasIlustrativa } from '../../lib/productImages.js';
const formatarReais=(c)=>(Number(c||0)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const emptyProduct=()=>({name:'',category:'Pizzas',description:'',price:'',kind:'SAVORY',station:'PIZZAIOLO',ingredients:'',allergens:'',halfHalfEnabled:false,requiresPrep:false,featured:false,available:true,foodInfoReviewed:false});


const sections=[['overview','Operação'],['motoboys','Motoboys e entregas'],['products','Cardápio'],['stock','Estoque'],['loyalty','Fidelidade'],['team','Equipe e permissões'],['tables','QR das mesas'],['freight','Fretes por bairro']];
const roleLabels={WAITER:'Garçom',CASHIER:'Caixa e bebidas',MANAGER:'Gerente',KITCHEN:'Cozinha',PIZZAIOLO:'Pizzaiolo',EXPEDITION:'Expedição',COURIER:'Entregador'};

export default function Gerencia({ user: usuario }){
 const navegar=useNavigate();
 const [params,setParams]=useSearchParams();
 const [operacao,setOp]=useState(null),[team,setTeam]=useState([]),[produtos,setProducts]=useState([]),[mesas,setTables]=useState([]),[pronto,setReady]=useState([]),[couriers,setCouriers]=useState([]),[selecionado,definirSelecao]=useState([]),[motoboy,setCourier]=useState(''),[novo,setNovo]=useState({code:'',name:'',role:'COURIER',pin:''}),[erro,setErro]=useState(''),[mensagem,setMsg]=useState(''),[editor,setEditor]=useState(null),[productFilter,setProductFilter]=useState(''),[savingProduct,setSavingProduct]=useState(false),[aba,definirAba]=useState(()=>params.get('aba')==='motoboys'?'motoboys':'overview'),[activeDeliveries,setActiveDeliveries]=useState([]),[tamanhos,setSizes]=useState([]),[draftSizes,setDraftSizes]=useState([]),[savingSizes,setSavingSizes]=useState(false);
 const [disponivel,setAvailable]=useState(null);
 const [zonasFrete,setZonasFrete]=useState([]);
 const editBox=useRef(null);
 const previousButton=useRef(null);
 const alertBox=useRef(null);
 useEffect(()=>{
   if(erro)alertBox.current?.scrollIntoView({block:'nearest'});
 },[erro]);
 const editing=!!editor;
 useEffect(()=>{
   if(!editing||aba!=='products')return;
   previousButton.current=document.activeElement;
   editBox.current?.focus({preventScroll:true});
   editBox.current?.scrollIntoView({block:'start'});
 },[editing,editor?.id,aba]);
 function cancelEdit(){
   setEditor(null);
   requestAnimationFrame(()=>previousButton.current?.focus());
 }
 function chooseTab(valor){
   definirAba(valor);
   setParams(valor==='motoboys'?{aba:'motoboys'}:{});
 }
 const filterText=termos(productFilter);
 const filtered=produtos.filter(p=>produtoCorresponde(p,filterText));
 const carregar=useCallback(async()=>{const resultado=await Promise.allSettled([api.get('/staff/admin/operation'),api.get('/staff/admin/team'),api.get('/staff/admin/products'),api.get('/staff/admin/tables'),api.get('/staff/delivery/ready'),api.get('/staff/delivery/couriers'),api.get('/staff/delivery/active'),api.get('/staff/freight')]);const ok=i=>resultado[i].status==='fulfilled'?resultado[i].value.data:null;const [a,b,c,d,e,f,g,h]=[0,1,2,3,4,5,6,7].map(i=>ok(i));if(a)setOp(a);if(b)setTeam(b.users||[]);if(c){setProducts(c.products||[]);setSizes(c.sizes||[]);setDraftSizes(c.sizes||[]);}if(d)setTables(d.tables||[]);if(e)setReady(e.deliveries||[]);if(f)setCouriers(f.couriers||[]);if(g)setActiveDeliveries(g.deliveries||[]);if(h)setZonasFrete(h.zonas||[]);setAvailable({products:!!c,team:!!b,tables:!!d,ready:!!e,freight:!!h});const failed=resultado.find(r=>r.status==='rejected');setErro(failed?'Parte dos dados não pôde ser carregada. Confira a conexão e atualize. '+(failed.reason?.message||''):'');},[]);
 useEffect(()=>{carregar()},[carregar]);
 async function saveOperation(){try{const {data: dados}=await api.put('/staff/admin/operation',operacao);setOp(dados);setMsg('Configuração operacional salva.');setErro('');}catch(e){setErro(e.message)}}
 async function toggleProduct(p){const motivo=window.prompt(`${p.available?'Pausar':'Reativar'} ${p.name}. Informe o motivo:`);if(!motivo)return;try{await api.post(`/staff/admin/products/${p.id}/availability`,{available:!p.available,reason: motivo});await carregar()}catch(e){setErro(e.message)}}
 function editProduct(p){setMsg('');setEditor({id:p.id,name:p.name,category:p.category||'',description:p.description||'',price:(Number(p.price_cents)/100).toFixed(2).replace('.',','),kind:p.kind,station:p.station,ingredients:p.ingredients||'',allergens:p.allergens||'',halfHalfEnabled:!!p.half_half_enabled,requiresPrep:!!p.requires_prep,featured:!!p.featured,available:!!p.available,foodInfoReviewed:!!p.food_info_reviewed});}
 async function saveProduct(e){e.preventDefault();const priceCents=converterReaisEmCentavos(editor.price);if(!Number.isSafeInteger(priceCents)||priceCents<1){setErro('Informe um preço válido e maior que zero.');return;}
  setSavingProduct(true);setErro('');setMsg('');try{const corpo={...editor,priceCents};delete corpo.id;delete corpo.price;
   if(editor.id)await api.put(`/staff/admin/products/${editor.id}`,corpo);else await api.post('/staff/admin/products',corpo);
   setEditor(null);await carregar();setMsg('Produto salvo.');
  }catch(falha){setErro(falha.message)}finally{setSavingProduct(false)}
 }
 async function saveSizes(e){e.preventDefault();setSavingSizes(true);setErro('');setMsg('');try{await api.put('/staff/admin/sizes',{sizes:draftSizes.map(s=>({code:s.code,name:s.name,extraCents:Number(s.extra_cents),sortOrder:Number(s.sort_order),active:!!s.active,slicesCount:Number(s.slices_count)}))});await carregar();setMsg('Quantidade de fatias por tamanho atualizada.');}catch(falha){setErro(falha.message)}finally{setSavingSizes(false)}}
 async function uploadImage(p,arquivo){if(!arquivo)return;if(!['image/png','image/jpeg','image/webp'].includes(arquivo.type)||arquivo.size>5*1024*1024){setErro('Use uma imagem PNG, JPG ou WebP de até 5 MB.');return;}
  try{await api.put(`/staff/admin/products/${p.id}/image`,arquivo,{headers:{'Content-Type':arquivo.type}});await carregar();setMsg('Imagem atualizada.');setErro('');}catch(falha){setErro(falha.message)}
 }
 async function toggleTeam(u){if(u.id===usuario?.id&&!u.active)return;if(!window.confirm(`${u.active?'Desativar':'Ativar'} acesso de ${u.name}?`))return;try{await api.post(`/staff/admin/team/${u.id}/active`,{active:!u.active});await carregar();setMsg('Acesso da equipe atualizado.');setErro('');}catch(falha){setErro(falha.message)}}
 async function criarUsuario(e){e.preventDefault();setErro('');setMsg('');try{await api.post('/staff/admin/team',novo);setNovo({code:'',name:'',role:'COURIER',pin:''});setMsg('Usuário criado.');await carregar()}catch(e){setErro(e.message)}}
 function toggleDelivery(id){definirSelecao(s=>s.includes(id)?s.filter(x=>x!==id):s.length>=3?s:[...s,id])}
 async function despachar(){if(!selecionado.length||!motoboy)return;try{await api.post('/staff/delivery/batch',{deliveryIds:selecionado,courierUserId:Number(motoboy)});definirSelecao([]);setCourier('');setMsg('Rota atribuída ao motoboy.');await carregar()}catch(e){setErro(e.message)}}
// ---------- Fretes por bairro ----------
 const [novoFrete,definirNovoFrete]=useState({bairro:'',cidade:'Lorena',estado:'SP',cep:'',taxa:'',ativo:true});
 const [editFrete,definirEditFrete]=useState(null);
 async function salvarFrete(){
   setErro('');setMsg('');
   try{
     const corpo={bairro:novoFrete.bairro,cidade:novoFrete.cidade,estado:novoFrete.estado,cep_referencia:novoFrete.cep,taxa_cents:Number(novoFrete.taxa||0),ativo:novoFrete.ativo};
     if(!corpo.bairro)throw new Error('Informe o bairro.');
     if(isNaN(corpo.taxa_cents)||corpo.taxa_cents<0)throw new Error('Informe uma taxa válida.');
     if(editFrete)await api.put(`/staff/freight/${editFrete.id}`,corpo);else await api.post('/staff/freight',corpo);
     definirNovoFrete({bairro:'',cidade:'Lorena',estado:'SP',cep:'',taxa:'',ativo:true});
     definirEditFrete(null);await carregar();setMsg('Frete salvo.');
   }catch(e){setErro(e.message)}
 }
 async function alternarFrete(z){
   setErro('');setMsg('');
   try{await api.post(`/staff/freight/${z.id}/active`,{active:!z.ativo});await carregar();setMsg('Status do frete atualizado.')}catch(e){setErro(e.message)}
 }
 async function excluirFrete(z){
   if(!window.confirm(`Excluir frete de ${z.bairro}, ${z.cidade}?`))return;
   setErro('');setMsg('');
   try{await api.delete(`/staff/freight/${z.id}`);await carregar();setMsg('Frete excluído.')}catch(e){setErro(e.message)}
 }
 if(!disponivel)return <CarregamentoForno>Carregando dados da unidade…</CarregamentoForno>;
 return (
  <div className="gerencia-screen">
   <header className="gerencia-topbar"><div><h1>Administração da unidade</h1><span>Usuário: {usuario?.name}</span></div><nav><button onClick={()=>navegar('/dashboard')}>Voltar aos indicadores</button><button onClick={()=>navegar('/clientes')}>Cadastro de clientes</button></nav></header>
   <main className="gerencia-main"><div className="gerencia-heading"><span>Resumo da unidade</span><button onClick={carregar}><Ico name="refresh" size={16}/> Atualizar dados</button></div>
   <div className="gerencia-overview-stats">
    <Indicator title="Produtos cadastrados" available={disponivel.products} count={produtos.length} detail={produtos.filter(p=>p.available).length+' disponíveis'}/>
    <Indicator title="Funcionários ativos" available={disponivel.team} count={team.filter(u=>u.active).length}/>
    <Indicator title="Mesas cadastradas" available={disponivel.tables} count={mesas.length}/>
    <Indicator title="Entregas a despachar" available={disponivel.ready} count={pronto.length}/>
   </div>
   <label className="section-chooser">Gerenciar
     <select value={aba} onChange={e=>chooseTab(e.target.value)}>{sections.map(([valor,rotulo])=><option key={valor} value={valor}>{rotulo}</option>)}</select>
   </label>
   <div className="gerencia-tabs" role="tablist" aria-label="Seções da gerência">{sections.map(([valor,rotulo])=><button key={valor} role="tab" aria-selected={aba===valor} tabIndex={aba===valor?0:-1} onKeyDown={evento=>{
     const abas=Array.from(evento.currentTarget.parentElement.querySelectorAll('[role=tab]'));
     const i=abas.indexOf(evento.currentTarget);
     const proximo={ArrowRight:(i+1)%abas.length,ArrowLeft:(i+abas.length-1)%abas.length,Home:0,End:abas.length-1}[evento.key];
     if(typeof proximo==='number'){evento.preventDefault();abas[proximo].focus();abas[proximo].click()}
    }} className={aba===valor?'active':''} onClick={()=>chooseTab(valor)}>{rotulo}</button>)}</div>
   {erro&&<div className="gerencia-alert" role="alert" ref={alertBox}>{erro}</div>}{mensagem&&<div className="gerencia-ok" role="status">{mensagem}</div>}
   <section className="gerencia-grid">
    <article className="gerencia-card" hidden={aba!=='overview'}><h3>Operação</h3>{operacao&&<div className="operation-fields"><div><h4>Formas de atendimento</h4><Toggle label="Acesso por QR ao cardápio" checked={!operacao.pauseQr} onChange={v=>setOp({...operacao,pauseQr:!v})}/><Toggle label="Pedido pelo celular da mesa (opcional)" checked={!!operacao.tableOrderEnabled} onChange={v=>setOp({...operacao,tableOrderEnabled:v})}/><Toggle label="Retirada" checked={!operacao.pausePickup} onChange={v=>setOp({...operacao,pausePickup:!v})}/><Toggle label="Delivery" checked={!operacao.pauseDelivery} onChange={v=>setOp({...operacao,pauseDelivery:!v})}/></div><div><label className="gerencia-label">Aviso do cardápio<textarea maxLength="300" value={operacao.notice||''} onChange={e=>setOp({...operacao,notice:e.target.value})}/></label><button className="gerencia-primary" onClick={saveOperation}>Salvar operação</button></div></div>}</article>
    <article className="gerencia-card" hidden={aba!=='team'}><div className="team-fields"><div><h3>Equipe</h3><p className="gerencia-muted">{team.filter(x=>x.active).length} usuários ativos</p>{team.map(x=><div className="gerencia-row" key={x.id}><span><strong>{x.name}</strong><small>{x.login_code} · {roleLabels[x.role]||x.role}</small></span><button className={x.active?'danger-soft':'success-soft'} disabled={x.id===usuario?.id} onClick={()=>toggleTeam(x)} title={x.id===usuario?.id?'Não é possível desativar a própria sessão':undefined}>{x.active?'Desativar':'Ativar'}</button></div>)}</div><form className="gerencia-team-form" onSubmit={criarUsuario}><h4>Novo funcionário</h4><label>Código de acesso<input autoComplete="off" aria-label="Código de acesso" placeholder="Código de acesso" value={novo.code} onChange={e=>setNovo({...novo,code:e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g,'')})} required/></label><label>Nome do funcionário<input aria-label="Nome do funcionário" placeholder="Nome" value={novo.name} onChange={e=>setNovo({...novo,name:e.target.value})} required/></label><label>Função<select aria-label="Função do funcionário" value={novo.role} onChange={e=>setNovo({...novo,role:e.target.value})}><option value="WAITER">Garçom</option><option value="COURIER">Motoboy</option><option value="KITCHEN">Cozinha</option><option value="PIZZAIOLO">Pizzaiolo</option><option value="EXPEDITION">Expedição</option><option value="CASHIER">Caixa e bebidas</option><option value="MANAGER">Gerente</option></select></label><label>PIN de acesso<input autoComplete="new-password" type="password" inputMode="numeric" minLength="6" maxLength="12" placeholder="PIN (mín. 6 dígitos)" value={novo.pin} onChange={e=>setNovo({...novo,pin:e.target.value.replace(/\D/g,'')})} required/></label><button className="gerencia-primary" type="submit">Criar usuário</button></form></div></article>
    <article className="gerencia-card gerencia-products" hidden={aba!=='products'}><div className="gerencia-card-title"><div><h3>Cardápio</h3><p className="gerencia-muted">{produtos.filter(x=>x.available).length} produtos disponíveis</p></div><button className="gerencia-primary" onClick={()=>setEditor(emptyProduct())}>Novo produto</button></div>
     <details className="size-disclosure"><summary>Tamanhos e divisão de fatias</summary><form className="gerencia-size-settings" onSubmit={saveSizes}><div className="gerencia-size-head"><div><p>Defina quantas fatias possui cada tamanho. O cliente distribui este total entre até quatro sabores.</p></div></div><div className="gerencia-size-list">{draftSizes.map((tamanho,i)=><label key={tamanho.code}><span>{tamanho.name} · {tamanho.discount_cents?'R$ '+(tamanho.discount_cents/100).toLocaleString('pt-BR')+' a menos':'preço do cardápio'}</span><input type="number" min="4" max="32" step="1" value={tamanho.slices_count} onChange={e=>setDraftSizes(anterior=>anterior.map((item,j)=>j===i?{...item,slices_count:e.target.value}:item))}/><small>fatias</small></label>)}</div><button type="submit" className="gerencia-primary" disabled={savingSizes||!tamanhos.length}>{savingSizes?'Salvando…':'Salvar fatias por tamanho'}</button></form></details>
     {editor&&<form className="gerencia-product-form" tabIndex={-1} ref={editBox} aria-label="Dados do produto" onSubmit={saveProduct}><h4>{editor.id?`Editar produto #${editor.id}`:'Cadastrar produto'}</h4>
       <label>Nome<input value={editor.name} maxLength="140" required onChange={e=>setEditor({...editor,name:e.target.value})}/></label>
       <label>Categoria<input value={editor.category} maxLength="80" required onChange={e=>setEditor({...editor,category:e.target.value})}/></label>
       <label>Preço base (R$)<input value={editor.price} inputMode="decimal" placeholder="0,00" required onChange={e=>setEditor({...editor,price:e.target.value})}/></label>
       <label>Tipo<select value={editor.kind} onChange={e=>setEditor({...editor,kind:e.target.value})}><option value="SAVORY">Salgado</option><option value="SWEET">Doce</option></select></label>
       <label>Preparo<select value={editor.station} onChange={e=>setEditor({...editor,station:e.target.value})}><option value="PIZZAIOLO">Pizzaiolo</option><option value="KITCHEN">Cozinha</option><option value="CASHIER">Caixa (bebidas)</option></select></label>
       <label>Descrição<textarea value={editor.description} maxLength="1000" onChange={e=>setEditor({...editor,description:e.target.value})}/></label>
       <label>Ingredientes<textarea value={editor.ingredients} maxLength="2000" onChange={e=>setEditor({...editor,ingredients:e.target.value})}/></label>
       <label>Alérgenos<textarea value={editor.allergens} maxLength="1000" onChange={e=>setEditor({...editor,allergens:e.target.value})}/></label>
       <div className="gerencia-product-checks">{[['halfHalfEnabled','Permitir meio a meio'],['requiresPrep','Exige pré-preparo'],['featured','Destacar no cardápio'],['available','Disponível para venda'],['foodInfoReviewed','Informações alimentares revisadas']].map(([campo,rotulo])=><label key={campo}><input type="checkbox" checked={editor[campo]} onChange={e=>setEditor({...editor,[campo]:e.target.checked})}/>{rotulo}</label>)}</div>
       <div className="gerencia-form-actions"><button type="submit" className="gerencia-primary" disabled={savingProduct}>{savingProduct?'Salvando…':'Salvar produto'}</button><button type="button" onClick={cancelEdit}>Cancelar</button></div>
     </form>}
     <div className="catalog-search">
      <label className="gerencia-search">Localizar produto<input type="search" placeholder="Nome, categoria ou ingrediente" enterKeyHint="search" value={productFilter} onChange={e=>setProductFilter(e.target.value)}/></label>
      <span role="status">{filtered.length} de {produtos.length} produtos</span>
     </div>
     <table className="catalog-table" aria-label="Produtos do cardápio">
      <thead><tr><th scope="col">Produto</th><th scope="col">Categoria</th><th scope="col">Preço</th><th scope="col">Situação</th><th scope="col">Ações</th></tr></thead>
      <tbody>{filtered.map(p=>{
       const foto=imagemIlustrativaDoProduto(p);
       return (
        <tr key={p.id}>
         <th scope="row"><div className="catalog-name">{foto&&<img width="42" height="42" loading="lazy" src={foto} alt={apenasIlustrativa(p)?'Imagem ilustrativa':''}/>}<span>{p.name}{apenasIlustrativa(p)&&<small>Foto ilustrativa</small>}</span></div></th>
         <td>{p.category}</td>
         <td>{formatarReais(p.price_cents)}</td>
         <td><span className={p.available?'catalog-live':'catalog-off'}>{p.available?'Disponível':'Pausado'}</span></td>
         <td><div className="gerencia-row-actions">
          <button aria-label={'Editar '+p.name} onClick={()=>editProduct(p)}>Editar</button>
          <label className="gerencia-image-action">Imagem<input type="file" aria-label={'Imagem de '+p.name} accept="image/png,image/jpeg,image/webp" onChange={e=>{uploadImage(p,e.target.files?.[0]);e.target.value=''}}/></label>
          <button aria-label={(p.available?'Pausar ':'Ativar ')+p.name} className={p.available?'danger-soft':'success-soft'} onClick={()=>toggleProduct(p)}>{p.available?'Pausar':'Ativar'}</button>
         </div></td>
        </tr>
       );})}</tbody>
     </table>
     {!filtered.length&&<p className="gerencia-muted" role="status">{produtos.length?'Nenhum produto encontrado. Tente outro nome ou categoria.':'Nenhum produto para exibir.'}</p>}
     </article>
    <article className="gerencia-card gerencia-tables" hidden={aba!=='tables'}><h3>QR das mesas</h3><PlacasDeMesa tables={mesas}/></article>
    <article className="gerencia-card gerencia-delivery" hidden={aba!=='motoboys'}><div className="gerencia-active-panel"><div><h3>Entregas em andamento</h3><p className="gerencia-muted">Dados reais do sistema. Somente pedidos atribuídos a entregadores cadastrados.</p></div><strong>{activeDeliveries.length} {activeDeliveries.length===1?'ativa':'ativas'}</strong></div>{activeDeliveries.length?<div className="gerencia-active-list">{activeDeliveries.map(d=><div className="gerencia-active-row" key={d.deliveryId}><span><strong>{d.courierName}</strong><small>Pedido #{d.orderId} · Parada {d.stopOrder||1}</small></span><b>{d.status==='IN_ROUTE'?'Em rota':'Atribuído'}</b></div>)}</div>:<div className="gerencia-empty">Sem entregas atribuídas no momento.</div>}<hr className="gerencia-section-divider"/><span className="gerencia-live-marker">DADOS DO SISTEMA</span><h3>Despacho de entregas</h3><p className="gerencia-muted">Selecione até 3 pedidos e um motoboy.</p>{pronto.length?pronto.map(d=><label className={`gerencia-delivery-row ${selecionado.includes(d.deliveryId)?'selected':''}`} key={d.deliveryId}><input type="checkbox" checked={selecionado.includes(d.deliveryId)} onChange={()=>toggleDelivery(d.deliveryId)}/><span><strong>Pedido #{d.orderId} · {d.customerName}</strong><small>{d.address?.street}, {d.address?.number} · {d.address?.neighborhood}</small></span><b>{formatarReais(d.totalCents)}</b></label>):<p className="gerencia-muted">Nenhuma entrega aguardando despacho.</p>}<div className="gerencia-dispatch-actions"><select value={motoboy} onChange={e=>setCourier(e.target.value)}><option value="">Selecione o motoboy</option>{couriers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><button className="gerencia-primary" disabled={!selecionado.length||!motoboy} onClick={despachar}>Atribuir rota ({selecionado.length})</button></div></article>
 <article className="gerencia-card gerencia-freight" hidden={aba!=='freight'}>
   <div className="gerencia-card-title">
     <div><h3>Fretes por bairro</h3><p className="gerencia-muted">Valores de entrega por bairro de Lorena-SP e região.</p></div>
     <button className="gerencia-primary" onClick={()=>{definirEditFrete(null);definirNovoFrete({bairro:'',cidade:'Lorena',estado:'SP',cep:'',taxa:'',ativo:true});}}>Novo frete</button>
   </div>
   {editFrete&&<form className="gerencia-freight-form" onSubmit={salvarFrete}>
     <h4>{editFrete.id?`Editar frete #${editFrete.id}`:'Novo frete'}</h4>
     <label>Bairro<input value={novoFrete.bairro} required onChange={e=>definirNovoFrete({...novoFrete,bairro:e.target.value})}/></label>
     <label>Cidade<input value={novoFrete.cidade} required onChange={e=>definirNovoFrete({...novoFrete,cidade:e.target.value})}/></label>
     <label>Estado<input value={novoFrete.estado} maxLength="2" onChange={e=>definirNovoFrete({...novoFrete,estado:e.target.value.toUpperCase()})}/></label>
     <label>CEP referência<input value={novoFrete.cep} onChange={e=>definirNovoFrete({...novoFrete,cep:e.target.value})}/></label>
     <label>Taxa (R$)<input value={novoFrete.taxa} inputMode="decimal" required onChange={e=>definirNovoFrete({...novoFrete,taxa:e.target.value})}/></label>
     <label className="gerencia-freight-active"><input type="checkbox" checked={novoFrete.ativo} onChange={e=>definirNovoFrete({...novoFrete,ativo:e.target.checked})}/> Ativo</label>
     <div className="gerencia-form-actions"><button type="submit" className="gerencia-primary">{editFrete?'Salvar':'Cadastrar'}</button><button type="button" onClick={()=>definirEditFrete(null)}>Cancelar</button></div>
   </form>}
   <table className="catalog-table" aria-label="Fretes por bairro">
     <thead><tr><th scope="col">Bairro</th><th scope="col">Cidade · UF</th><th scope="col">CEP ref.</th><th scope="col">Taxa</th><th scope="col">Situação</th><th scope="col">Ações</th></tr></thead>
     <tbody>
       {zonasFrete.map(z => (
        <tr key={z.id}>
         <th scope="row">{z.bairro}</th>
         <td>{z.cidade} · {z.estado}</td>
         <td>{z.cep_referencia||'—'}</td>
         <td>{formatarReais(z.taxa_cents)}</td>
         <td><span className={z.ativo?'catalog-live':'catalog-off'}>{z.ativo?'Ativo':'Inativo'}</span></td>
         <td><div className="gerencia-row-actions">
           <button onClick={()=>{definirEditFrete(z);definirNovoFrete({bairro:z.bairro,cidade:z.cidade,estado:z.estado,cep:z.cep_referencia||'',taxa:(z.taxa_cents/100).toFixed(2),ativo:Boolean(z.ativo)});}}>Editar</button>
           <button className={z.ativo?'danger-soft':'success-soft'} onClick={()=>alternarFrete(z)}>{z.ativo?'Desativar':'Ativar'}</button>
           <button className="danger-soft" onClick={()=>excluirFrete(z)}>Excluir</button>
         </div></td>
       </tr>
      ))}
       {!zonasFrete.length&&<tr><td colSpan="6" className="gerencia-muted" role="status">Nenhum frete cadastrado. Adicione o primeiro bairro acima.</td></tr>}
     </tbody>
   </table>
 </article>
   </section>{aba==='stock'&&<IngredientStock/>}{aba==='loyalty'&&<Loyalty/>}{aba==='motoboys'&&<div className="gerencia-riders-area"><div className="gerencia-riders-heading"><h3>Mapa de treinamento</h3><p>Simulação visual para apresentação e testes. Não representa entregas reais. Os despachos acima continuam conectados ao banco.</p></div><SimulacaoEntregas /></div>}</main>
  </div>
 );
}
function Toggle({label: rotulo,checked: conferido,onChange: aoAlterar}){return <label className="gerencia-toggle"><span>{rotulo}</span><input type="checkbox" checked={conferido} onChange={e=>aoAlterar(e.target.checked)}/></label>;}
function Indicator({title: titulo,available: disponivel,count: contagem,detail: detalhe}){
 return <div><span>{titulo}</span><strong>{disponivel?contagem:'N/D'}</strong>{(!disponivel||detalhe)&&<small>{disponivel?detalhe:'Dado indisponível'}</small>}</div>;
}
