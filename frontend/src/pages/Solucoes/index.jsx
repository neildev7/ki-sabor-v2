import { useEffect, useMemo, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import {MenuBook,MenuPrices} from '../Cardapio/MenuBook';
import {illustrativeProductImage,illustrativeOnly} from '../../lib/productImages';
import {Brand,Icon,Dialog} from '../../components/House';
import './Solucoes.css';

const modules = [
  { id:'whatsapp', name:'WhatsApp com IA', description:'Pedidos e avisos pelo WhatsApp.', type:'Integração', key:'Token da API oficial do WhatsApp' },
  { id:'waiter', name:'App Garçom', description:'Pedidos e entregas por mesa, com filtro para cada salão.', type:'Disponível' },
  { id:'stone', name:'App Garçom Stone', description:'Pedidos e pagamentos pela maquininha.', type:'Integração', key:'Credenciais Stone' },
  { id:'courier', name:'App Entregador', description:'Paradas da rota e acertos com o caixa da frente.', type:'Disponível' },
  { id:'pdv', name:'PDV / Caixa', description:'Vendas por mesa e fechamento de cada caixa.', type:'Disponível' },
  { id:'kds', name:'Monitor de Cozinha (KDS)', description:'Filas de preparo para cozinha e pizzaiolo.', type:'Disponível' },
  { id:'fiscal', name:'Emissão Fiscal', description:'Comprovante em PDF e impressão. NFC-e depende de emissor configurado.', type:'Integração', key:'Certificado e credencial fiscal' },
  { id:'finance', name:'Financeiro', description:'Abertura, sangrias, suprimentos e fechamento.', type:'Disponível' },
  { id:'stock', name:'Estoque', description:'Saldo e consumo dos ingredientes.', type:'Indisponível' },
  { id:'online', name:'Pagamento online', description:'Pix ou cartão antes do preparo.', type:'Integração', key:'Chaves do provedor de pagamento' },
  { id:'tef', name:'Pagamento TEF', description:'Pagamento na maquininha ligado ao caixa.', type:'Integração', key:'Credenciais do adquirente / TEF' },
  { id:'loyalty', name:'Programa de fidelidade', description:'Cashback e cupons.', type:'Indisponível' },
  { id:'marketing', name:'Marketing', description:'Campanhas e promoções.', type:'Indisponível' },
  { id:'reports', name:'Relatórios avançados', description:'Vendas por período e tempo de preparo.', type:'Disponível' },
  { id:'scale', name:'Balança', description:'Venda de produtos por peso.', type:'Integração', key:'Driver e configuração da balança' },
];

const initiallyActive = ['waiter', 'courier', 'pdv', 'kds', 'finance', 'reports'];

export default function Solucoes() {
  const [menu,setMenu]=useState({products:[]});
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  const [detail,select]=useState(null);
  const system=useRef(null);
  useEffect(()=>{
    let live=true;
    api.get('/public/menu').then(({data})=>{if(live)setMenu(data)})
      .catch(e=>{if(live)setError(e.message)}).finally(()=>{if(live)setLoading(false)});
    return ()=>{live=false};
  },[]);
  function openSystem(){
    system.current.open=true;
    system.current.querySelector('summary').focus({preventScroll:true});
    system.current.scrollIntoView({block:'start'});
  }
  const navigate = useNavigate();
  const [active, setActive] = useState(initiallyActive);
  const [filter, setFilter] = useState('Todos');
  const [notice, setNotice] = useState('');
  const shown = useMemo(() => modules.filter((item) => filter === 'Todos' || item.type === filter), [filter]);
  const enabled = active.length;
  function toggle(item) {
    setActive((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id]);
    setNotice(active.includes(item.id) ? `${item.name} removido da seleção.` : `${item.name} adicionado à seleção.`);
  }

  return <div className="casa">
    <header className="casa-bar">
      <a href="#cardapio" aria-label="Ki Sabor, cardápio"><Brand/></a>
      <nav aria-label="Navegação da apresentação">
        <a href="#cardapio">Cardápio</a>
        <button onClick={()=>navigate('/')}>Fazer pedido</button>
        <button onClick={openSystem}>Sistema</button>
      </nav>
      <button className="casa-team" onClick={()=>navigate('/login')}>Equipe</button>
    </header>
    {loading?<div className="oven-loading" role="status">Carregando cardápio…</div>:<>
    <div className="menu-entry"><button className="forno-table" onClick={()=>navigate('/')}>Fazer pedido <Icon name="arrow"/></button></div>
    <MenuBook preview assisted menu={menu} error={error} loading={loading} onRetry={()=>location.reload()} onSelect={select}>
      {detail&&<Dialog className="menu-dialog consultation" label={detail.name} onClose={()=>select(null)}>
        <div className="ks-menu-details">
         <button type="button" className="ks-menu-details-close" aria-label="Fechar detalhes" onClick={()=>select(null)}><Icon name="close"/></button>
         {illustrativeProductImage(detail)&&<img src={illustrativeProductImage(detail)} alt=""/>}
         <div className="ks-menu-details-body">
          {illustrativeOnly(detail)&&<small>Foto ilustrativa</small>}
          <h2>{detail.name}</h2>
          <MenuPrices menu={menu} product={detail}/>
          <p>{detail.description}</p>
          {detail.ingredients&&detail.ingredients!==detail.description&&<p>{detail.ingredients}</p>}
          {detail.allergens&&<p>Alérgenos: {detail.allergens}</p>}
          <button className="house-action" onClick={()=>navigate('/')}>Fazer pedido</button>
          <button className="house-link" onClick={()=>select(null)}>Voltar ao cardápio</button>
         </div>
        </div>
      </Dialog>}
    </MenuBook>
    </>}
    <details ref={system} className="showroom">
     <summary>O sistema da pizzaria</summary>
     <section id="solucoes">
      <div className="show-filters">
        <div role="group" aria-label="Filtrar recursos">
          {['Todos','Disponível','Integração','Indisponível'].map(type=><button key={type} aria-pressed={filter===type} onClick={()=>setFilter(type)}>{type}</button>)}
        </div>
        <strong>{enabled} na seleção</strong>
      </div>
      <p className="show-summary" role="status">{notice||'Escolha os recursos para a apresentação.'} A seleção não ativa serviços.</p>
      {shown.map(item=><article key={item.id}>
        <div><h3>{item.name}</h3><p>{item.description}</p></div>
        <div><strong>{item.type}</strong>{item.key&&<small>{item.key}</small>}</div>
        <button aria-label={'Selecionar '+item.name} aria-pressed={active.includes(item.id)} onClick={()=>toggle(item)}>
          <Icon name={active.includes(item.id)?'check':'plus'}/>{active.includes(item.id)?'Selecionado':'Selecionar'}
        </button>
      </article>)}
    </section>
    <section id="integracoes">
      <h2>Sobre a demonstração</h2>
      <p>Os pedidos de teste aparecem na cozinha, no caixa do salão e nos relatórios. A frente cuida das retiradas e dos motoboys.</p>
      <p>WhatsApp, Stone, emissão fiscal, pagamento online, TEF e balança dependem de integração com os fornecedores.</p>
      <button className="house-action" onClick={()=>navigate('/login')}>Entrar na operação <Icon name="arrow"/></button>
    </section>
    </details>
    <footer className="casa-bar"><Brand/><button className="house-link" onClick={()=>window.scrollTo({top:0})}>Voltar ao topo</button></footer>
  </div>;
}
