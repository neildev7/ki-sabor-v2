import { useEffect, useMemo, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import {MenuBook as LivroDoCardapio,MenuPrices as PrecosDoCardapio} from '../Cardapio/MenuBook';
import {illustrativeProductImage as imagemIlustrativaDoProduto,illustrativeOnly as apenasIlustrativa} from '../../lib/productImages';
import {Brand as Marca,Icon as Icone,Dialog as CaixaDeDialogo} from '../../components/House';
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
  const [menu,definirCardapio]=useState({products:[]});
  const [erro,definirErro]=useState('');
  const [carregando,definirCarregamento]=useState(true);
  const [detalhe,selecionar]=useState(null);
  const system=useRef(null);
  useEffect(()=>{
    let live=true;
    api.get('/public/menu').then(({data: dados})=>{if(live)definirCardapio(dados)})
      .catch(e=>{if(live)definirErro(e.message)}).finally(()=>{if(live)definirCarregamento(false)});
    return ()=>{live=false};
  },[]);
  function openSystem(){
    system.current.open=true;
    system.current.querySelector('summary').focus({preventScroll:true});
    system.current.scrollIntoView({block:'start'});
  }
  const navegar = useNavigate();
  const [ativo, setActive] = useState(initiallyActive);
  const [filtro, definirFiltro] = useState('Todos');
  const [aviso, definirAviso] = useState('');
  const shown = useMemo(() => modules.filter((item) => filtro === 'Todos' || item.type === filtro), [filtro]);
  const habilitado = ativo.length;
  function toggle(item) {
    setActive((atual) => atual.includes(item.id) ? atual.filter((id) => id !== item.id) : [...atual, item.id]);
    definirAviso(ativo.includes(item.id) ? `${item.name} removido da seleção.` : `${item.name} adicionado à seleção.`);
  }

  return (
    <div className="casa">
      <header className="casa-bar">
        <a href="#cardapio" aria-label="Ki Sabor, cardápio"><Marca/></a>
        <nav aria-label="Navegação da apresentação">
          <a href="#cardapio">Cardápio</a>
          <button onClick={()=>navegar('/')}>Fazer pedido</button>
          <button onClick={openSystem}>Sistema</button>
        </nav>
        <button className="casa-team" onClick={()=>navegar('/login')}>Equipe</button>
      </header>
      {carregando?<div className="oven-loading" role="status">Carregando cardápio…</div>:<>
      <div className="menu-entry"><button className="forno-table" onClick={()=>navegar('/')}>Fazer pedido <Icone name="arrow"/></button></div>
      <LivroDoCardapio preview assisted menu={menu} error={erro} loading={carregando} onRetry={()=>location.reload()} onSelect={selecionar}>
        {detalhe&&<CaixaDeDialogo className="menu-dialog consultation" label={detalhe.name} onClose={()=>selecionar(null)}>
          <div className="ks-menu-details">
           <button type="button" className="ks-menu-details-close" aria-label="Fechar detalhes" onClick={()=>selecionar(null)}><Icone name="close"/></button>
           {imagemIlustrativaDoProduto(detalhe)&&<img src={imagemIlustrativaDoProduto(detalhe)} alt=""/>}
           <div className="ks-menu-details-body">
            {apenasIlustrativa(detalhe)&&<small>Foto ilustrativa</small>}
            <h2>{detalhe.name}</h2>
            <PrecosDoCardapio menu={menu} product={detalhe}/>
            <p>{detalhe.description}</p>
            {detalhe.ingredients&&detalhe.ingredients!==detalhe.description&&<p>{detalhe.ingredients}</p>}
            {detalhe.allergens&&<p>Alérgenos: {detalhe.allergens}</p>}
            <button className="house-action" onClick={()=>navegar('/')}>Fazer pedido</button>
            <button className="house-link" onClick={()=>selecionar(null)}>Voltar ao cardápio</button>
           </div>
          </div>
        </CaixaDeDialogo>}
      </LivroDoCardapio>
      </>}
      <details ref={system} className="showroom">
       <summary>O sistema da pizzaria</summary>
       <section id="solucoes">
        <div className="show-filters">
          <div role="group" aria-label="Filtrar recursos">
            {['Todos','Disponível','Integração','Indisponível'].map(tipo=><button key={tipo} aria-pressed={filtro===tipo} onClick={()=>definirFiltro(tipo)}>{tipo}</button>)}
          </div>
          <strong>{habilitado} na seleção</strong>
        </div>
        <p className="show-summary" role="status">{aviso||'Escolha os recursos para a apresentação.'} A seleção não ativa serviços.</p>
        {shown.map(item=><article key={item.id}>
          <div><h3>{item.name}</h3><p>{item.description}</p></div>
          <div><strong>{item.type}</strong>{item.key&&<small>{item.key}</small>}</div>
          <button aria-label={'Selecionar '+item.name} aria-pressed={ativo.includes(item.id)} onClick={()=>toggle(item)}>
            <Icone name={ativo.includes(item.id)?'check':'plus'}/>{ativo.includes(item.id)?'Selecionado':'Selecionar'}
          </button>
        </article>)}
      </section>
      <section id="integracoes">
        <h2>Sobre a demonstração</h2>
        <p>Os pedidos de teste aparecem na cozinha, no caixa do salão e nos relatórios. A frente cuida das retiradas e dos motoboys.</p>
        <p>WhatsApp, Stone, emissão fiscal, pagamento online, TEF e balança dependem de integração com os fornecedores.</p>
        <button className="house-action" onClick={()=>navegar('/login')}>Entrar na operação <Icone name="arrow"/></button>
      </section>
      </details>
      <footer className="casa-bar"><Marca/><button className="house-link" onClick={()=>window.scrollTo({top:0})}>Voltar ao topo</button></footer>
    </div>
  );
}
