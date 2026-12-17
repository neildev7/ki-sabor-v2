import {Link} from 'react-router-dom';

export default function IdentificacaoPedido({contato,aoAlterar,ocupado}){
 const atualizar=(campo,valor)=>aoAlterar({...contato,[campo]:valor});
 return (
  <section className="site-details" aria-labelledby="identificacao-pedido">
   <h2 id="identificacao-pedido">Identificação do pedido</h2>
   <p>Informe os dados de quem podemos contatar sobre o pedido.</p>
   <fieldset disabled={ocupado} aria-labelledby="identificacao-pedido">
    <label>Nome<input required autoComplete="name" value={contato.customerName} minLength={2} maxLength={120} onChange={e=>atualizar('customerName',e.target.value)}/></label>
    <label>Telefone com DDD<input required type="tel" autoComplete="tel" value={contato.customerPhone} maxLength={24} onChange={e=>atualizar('customerPhone',e.target.value)}/></label>
    <label>CPF<input required inputMode="numeric" autoComplete="off" value={contato.customerCpf} maxLength={14} onChange={e=>atualizar('customerCpf',e.target.value)}/></label>
   </fieldset>
   <Link to="/privacidade" target="_blank" rel="noopener">Como usamos seus dados</Link>
  </section>
 );
}
