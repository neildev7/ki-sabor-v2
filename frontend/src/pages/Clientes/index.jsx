import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import './Clientes.css';

const formatarReais = centavos => (Number(centavos || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const blank = () => ({ name: '', phone: '', notes: '', address: { street: '', number: '', complement: '', neighborhood: '', city: '', zip: '' } });
const addressFields = [['street','Rua'], ['number','Número'], ['complement','Complemento'], ['neighborhood','Bairro'], ['city','Cidade'], ['zip','CEP']];

export default function Clientes() {
  const navegar = useNavigate();
  const detalhe=useRef(null);
  const listSearch=useRef(null);
  const editing=useRef(false);
  const [busca,definirBusca] = useState('');
  const [customers,setCustomers] = useState([]);
  const [selecionado,definirSelecao] = useState(null);
  const [editor,setEditor] = useState(null);
  const [carregando,definirCarregamento] = useState(true);
  const [ocupado,definirOcupado] = useState(false);
  const [erro,definirErro] = useState('');
  const [mensagem,setMessage] = useState('');

  const carregar = useCallback(async (term='') => {
    try {
      const {data: dados} = await api.get(`/staff/customers?search=${encodeURIComponent(term.trim())}`);
      setCustomers(dados.customers || []); definirErro('');
    } catch (e) { definirErro(e.message); }
    finally { definirCarregamento(false); }
  },[]);
  useEffect(() => { carregar(); },[carregar]);

  useEffect(()=>{
    if(!editor&&!selecionado){editing.current=false;return;}
    if(editor&&editing.current)return;
    editing.current=!!editor;
    if(window.matchMedia('(max-width:900px)').matches){
      detalhe.current?.focus({preventScroll:true});
      detalhe.current?.scrollIntoView({block:'start'});
    }
  },[selecionado,editor]);
  async function visualizacao(id) {
    setEditor(null); setMessage('');
    try { const {data: dados} = await api.get(`/staff/customers/${id}`); definirSelecao(dados); definirErro(''); }
    catch(e) { definirErro(e.message); }
  }
  function newCustomer() { definirSelecao(null); setEditor({ ...blank() }); setMessage(''); }
  function edit() { setEditor({ ...selecionado.customer, address: { ...blank().address, ...selecionado.customer.address } }); }
  function changeAddress(campo,valor) { setEditor(anterior => ({ ...anterior, address: { ...anterior.address, [campo]:valor } })); }
  async function save(e) {
    e.preventDefault(); if (ocupado) return;
    definirOcupado(true); definirErro('');
    try {
      if (editor.id) await api.put(`/staff/customers/${editor.id}`,editor);
      else await api.post('/staff/customers',editor);
      definirSelecao(null);setEditor(null);await carregar(busca);
      setMessage('Cadastro salvo com segurança.');
    } catch (e) { definirErro(e.message); }
    finally { definirOcupado(false); }
  }
  async function remove() {
    if (!selecionado || !window.confirm('Excluir o cadastro deste cliente? O histórico financeiro dos pedidos será preservado.')) return;
    definirOcupado(true);definirErro('');
    try { await api.delete(`/staff/customers/${selecionado.customer.id}`);definirSelecao(null);await carregar(busca);setMessage('Cadastro excluído.'); }
    catch (e) { definirErro(e.message); }
    finally { definirOcupado(false); }
  }
  return (
    <div className="clientes-page">
      <header className="clientes-header"><div><h1>Ki-Sabor</h1><span>Clientes</span></div><nav><button onClick={()=>navegar('/gerencia')}>Gerência</button><button onClick={()=>navegar('/dashboard')}>Dashboard</button></nav></header>
      <main className="clientes-main">
        <div className="clientes-heading"><span>Cadastro e histórico</span><button className="clientes-primary" onClick={newCustomer}>Cadastrar cliente</button></div>
        {erro&&<p role="alert" className="clientes-error">{erro}</p>}{mensagem&&<p role="status" className="clientes-success">{mensagem}</p>}
        <form className="clientes-search" onSubmit={e=>{e.preventDefault();carregar(busca)}}>
          <label htmlFor="customer-search">Nome ou telefone</label><div><input id="customer-search" ref={listSearch} type="search" enterKeyHint="search" placeholder="Pesquisar cadastro" value={busca} onChange={e=>definirBusca(e.target.value)} maxLength="120"/><button type="submit">Buscar</button></div>
        </form>
        <div className="clientes-layout">
          <section className="clientes-list" aria-label="Cadastros de clientes">
            {carregando?<p>Consultando clientes...</p>:customers.length===0?<p>Nenhum cliente cadastrado para esta busca.</p>:customers.map(c=><button key={c.id} aria-pressed={selecionado?.customer.id===c.id} className={`clientes-item ${selecionado?.customer.id===c.id?'clientes-item-selected':''}`} onClick={()=>visualizacao(c.id)}><strong>{c.name}</strong><span>{c.phone}</span><small>{c.paidOrders} pedido(s) pago(s) · {formatarReais(c.totalPaidCents)}</small></button>)}
          </section>
          <section className="clientes-detail" ref={detalhe} tabIndex={-1} aria-label="Dados do cliente">
            {(selecionado||editor)&&<button className="back-to-customers house-link" type="button" onClick={()=>{listSearch.current?.scrollIntoView({block:'center'});listSearch.current?.focus({preventScroll:true})}}>Voltar à busca</button>}
            {editor?<form onSubmit={save} className="clientes-form"><h3>{editor.id?'Editar cliente':'Novo cliente'}</h3>
              <div className="clientes-fields"><label>Nome<input required maxLength="120" value={editor.name} onChange={e=>setEditor({...editor,name:e.target.value})}/></label><label>Telefone<input required inputMode="tel" maxLength="24" placeholder="DDD + número" value={editor.phone} onChange={e=>setEditor({...editor,phone:e.target.value})}/></label></div>
              <h4>Endereço cadastrado (opcional)</h4><div className="clientes-fields">{addressFields.map(([chave,rotulo])=><label key={chave}>{rotulo}<input maxLength="160" value={editor.address?.[chave]||''} onChange={e=>changeAddress(chave,e.target.value)}/></label>)}</div>
              <label className="clientes-notes">Observações para atendimento<textarea maxLength="500" value={editor.notes||''} onChange={e=>setEditor({...editor,notes:e.target.value})}/></label>
              <p className="clientes-note">Guarde apenas informações necessárias para atender o cliente. Endereço e observações são criptografados no banco.</p>
              <div className="clientes-actions"><button className="clientes-primary" type="submit" disabled={ocupado}>{ocupado?'Salvando…':'Salvar cadastro'}</button><button type="button" onClick={()=>setEditor(null)}>Cancelar</button></div>
            </form>:selecionado?<>
              <div className="clientes-detail-header"><div><h3>{selecionado.customer.name}</h3><p>{selecionado.customer.phone}</p></div><div className="clientes-actions"><button onClick={edit}>Editar</button><button className="clientes-delete" onClick={remove} disabled={ocupado}>Excluir</button></div></div>
              {selecionado.customer.address?.street&&<p className="clientes-address"><strong>Endereço: </strong>{[selecionado.customer.address.street,selecionado.customer.address.number,selecionado.customer.address.neighborhood,selecionado.customer.address.city].filter(Boolean).join(', ')}</p>}
              {selecionado.customer.notes&&<p className="clientes-address"><strong>Observações: </strong>{selecionado.customer.notes}</p>}
              <h4>Histórico de pedidos (até 100 mais recentes)</h4><div className="clientes-history">{selecionado.orders.length?selecionado.orders.map(o=><div className="clientes-order" key={o.id}><span><strong>#{o.id}</strong> · {o.channel} · {o.status}<small>{new Date(o.created_at).toLocaleString('pt-BR')}</small></span><strong>{formatarReais(o.total_cents)}</strong></div>):<p>Nenhum pedido encontrado para este telefone.</p>}</div>
              <p className="clientes-note">O histórico é vinculado ao telefone informado no pedido. Pagamentos e cancelamentos permanecem no histórico financeiro, mesmo quando o cadastro é excluído.</p>
            </>:<div className="clientes-placeholder">Selecione um cliente ou cadastre um novo para consultar seus dados e pedidos.</div>}
          </section>
        </div>
      </main>
    </div>
  );
}
