import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import './Clientes.css';

const money = cents => (Number(cents || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const blank = () => ({ name: '', phone: '', notes: '', address: { street: '', number: '', complement: '', neighborhood: '', city: '', zip: '' } });
const addressFields = [['street','Rua'], ['number','Número'], ['complement','Complemento'], ['neighborhood','Bairro'], ['city','Cidade'], ['zip','CEP']];

export default function Clientes() {
  const navigate = useNavigate();
  const detail=useRef(null);
  const listSearch=useRef(null);
  const editing=useRef(false);
  const [search,setSearch] = useState('');
  const [customers,setCustomers] = useState([]);
  const [selected,setSelected] = useState(null);
  const [editor,setEditor] = useState(null);
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [message,setMessage] = useState('');

  const load = useCallback(async (term='') => {
    try {
      const {data} = await api.get(`/staff/customers?search=${encodeURIComponent(term.trim())}`);
      setCustomers(data.customers || []); setError('');
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  },[]);
  useEffect(() => { load(); },[load]);

  useEffect(()=>{
    if(!editor&&!selected){editing.current=false;return;}
    if(editor&&editing.current)return;
    editing.current=!!editor;
    if(window.matchMedia('(max-width:900px)').matches){
      detail.current?.focus({preventScroll:true});
      detail.current?.scrollIntoView({block:'start'});
    }
  },[selected,editor]);
  async function view(id) {
    setEditor(null); setMessage('');
    try { const {data} = await api.get(`/staff/customers/${id}`); setSelected(data); setError(''); }
    catch(e) { setError(e.message); }
  }
  function newCustomer() { setSelected(null); setEditor({ ...blank() }); setMessage(''); }
  function edit() { setEditor({ ...selected.customer, address: { ...blank().address, ...selected.customer.address } }); }
  function changeAddress(field,value) { setEditor(old => ({ ...old, address: { ...old.address, [field]:value } })); }
  async function save(e) {
    e.preventDefault(); if (busy) return;
    setBusy(true); setError('');
    try {
      if (editor.id) await api.put(`/staff/customers/${editor.id}`,editor);
      else await api.post('/staff/customers',editor);
      setSelected(null);setEditor(null);await load(search);
      setMessage('Cadastro salvo com segurança.');
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (!selected || !window.confirm('Excluir o cadastro deste cliente? O histórico financeiro dos pedidos será preservado.')) return;
    setBusy(true);setError('');
    try { await api.delete(`/staff/customers/${selected.customer.id}`);setSelected(null);await load(search);setMessage('Cadastro excluído.'); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  return <div className="clientes-page">
    <header className="clientes-header"><div><h1>Ki-Sabor</h1><span>Clientes</span></div><nav><button onClick={()=>navigate('/gerencia')}>Gerência</button><button onClick={()=>navigate('/dashboard')}>Dashboard</button></nav></header>
    <main className="clientes-main">
      <div className="clientes-heading"><span>Cadastro e histórico</span><button className="clientes-primary" onClick={newCustomer}>Cadastrar cliente</button></div>
      {error&&<p role="alert" className="clientes-error">{error}</p>}{message&&<p role="status" className="clientes-success">{message}</p>}
      <form className="clientes-search" onSubmit={e=>{e.preventDefault();load(search)}}>
        <label htmlFor="customer-search">Nome ou telefone</label><div><input id="customer-search" ref={listSearch} type="search" enterKeyHint="search" placeholder="Pesquisar cadastro" value={search} onChange={e=>setSearch(e.target.value)} maxLength="120"/><button type="submit">Buscar</button></div>
      </form>
      <div className="clientes-layout">
        <section className="clientes-list" aria-label="Cadastros de clientes">
          {loading?<p>Consultando clientes...</p>:customers.length===0?<p>Nenhum cliente cadastrado para esta busca.</p>:customers.map(c=><button key={c.id} aria-pressed={selected?.customer.id===c.id} className={`clientes-item ${selected?.customer.id===c.id?'clientes-item-selected':''}`} onClick={()=>view(c.id)}><strong>{c.name}</strong><span>{c.phone}</span><small>{c.paidOrders} pedido(s) pago(s) · {money(c.totalPaidCents)}</small></button>)}
        </section>
        <section className="clientes-detail" ref={detail} tabIndex={-1} aria-label="Dados do cliente">
          {(selected||editor)&&<button className="back-to-customers house-link" type="button" onClick={()=>{listSearch.current?.scrollIntoView({block:'center'});listSearch.current?.focus({preventScroll:true})}}>Voltar à busca</button>}
          {editor?<form onSubmit={save} className="clientes-form"><h3>{editor.id?'Editar cliente':'Novo cliente'}</h3>
            <div className="clientes-fields"><label>Nome<input required maxLength="120" value={editor.name} onChange={e=>setEditor({...editor,name:e.target.value})}/></label><label>Telefone<input required inputMode="tel" maxLength="24" placeholder="DDD + número" value={editor.phone} onChange={e=>setEditor({...editor,phone:e.target.value})}/></label></div>
            <h4>Endereço cadastrado (opcional)</h4><div className="clientes-fields">{addressFields.map(([key,label])=><label key={key}>{label}<input maxLength="160" value={editor.address?.[key]||''} onChange={e=>changeAddress(key,e.target.value)}/></label>)}</div>
            <label className="clientes-notes">Observações para atendimento<textarea maxLength="500" value={editor.notes||''} onChange={e=>setEditor({...editor,notes:e.target.value})}/></label>
            <p className="clientes-note">Guarde apenas informações necessárias para atender o cliente. Endereço e observações são criptografados no banco.</p>
            <div className="clientes-actions"><button className="clientes-primary" type="submit" disabled={busy}>{busy?'Salvando…':'Salvar cadastro'}</button><button type="button" onClick={()=>setEditor(null)}>Cancelar</button></div>
          </form>:selected?<>
            <div className="clientes-detail-header"><div><h3>{selected.customer.name}</h3><p>{selected.customer.phone}</p></div><div className="clientes-actions"><button onClick={edit}>Editar</button><button className="clientes-delete" onClick={remove} disabled={busy}>Excluir</button></div></div>
            {selected.customer.address?.street&&<p className="clientes-address"><strong>Endereço: </strong>{[selected.customer.address.street,selected.customer.address.number,selected.customer.address.neighborhood,selected.customer.address.city].filter(Boolean).join(', ')}</p>}
            {selected.customer.notes&&<p className="clientes-address"><strong>Observações: </strong>{selected.customer.notes}</p>}
            <h4>Histórico de pedidos (até 100 mais recentes)</h4><div className="clientes-history">{selected.orders.length?selected.orders.map(o=><div className="clientes-order" key={o.id}><span><strong>#{o.id}</strong> · {o.channel} · {o.status}<small>{new Date(o.created_at).toLocaleString('pt-BR')}</small></span><strong>{money(o.total_cents)}</strong></div>):<p>Nenhum pedido encontrado para este telefone.</p>}</div>
            <p className="clientes-note">O histórico é vinculado ao telefone informado no pedido. Pagamentos e cancelamentos permanecem no histórico financeiro, mesmo quando o cadastro é excluído.</p>
          </>:<div className="clientes-placeholder">Selecione um cliente ou cadastre um novo para consultar seus dados e pedidos.</div>}
        </section>
      </div>
    </main>
  </div>;
}
