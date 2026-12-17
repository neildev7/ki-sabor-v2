import {useState} from 'react';
import api from '../../services/api';
import {illustrativeProductImage as imagemIlustrativaDoProduto,illustrativeOnly as apenasIlustrativa} from '../../lib/productImages.js';
import {MenuBook as LivroDoCardapio,MenuPrices as PrecosDoCardapio} from './MenuBook';
import {Dialog as CaixaDeDialogo,Icon as Icone} from '../../components/House';

function ConsultaDoCardapio(
 {menu,loading: carregando,error: erro,onRetry: aoTentarNovamente,tableNumber: numeroMesa,session: sessao}
) {
 const [selecionado,definirSelecao]=useState(null),[chamada,setCall]=useState({kind:'',message:''});
 async function callWaiter(produto){
  if(!sessao){setCall({kind:'error',message:'Não foi possível identificar a mesa. Abra novamente o QR da mesa.'});return;}
  setCall({kind:'pending',message:'Chamando a equipe…'});
  try{const {data: dados}=await api.post('/public/call',{reason:(produto?'Pedido sobre '+produto.name:'Atendimento na mesa').slice(0,160)},{headers:{'X-Table-Session':sessao}});setCall({kind:'success',message:dados.existing?'A equipe já foi avisada desta mesa.':'Pronto! O garçom foi chamado para sua mesa.'});}catch(e){setCall({kind:'error',message:e.message||'Não foi possível chamar a equipe. Tente novamente.'});}
 }
 return (
  <LivroDoCardapio menu={menu} tableNumber={numeroMesa} assisted loading={carregando} error={erro} onRetry={aoTentarNovamente}
    onSelect={produto=>{if(chamada.kind!=='pending')setCall({kind:'',message:''});definirSelecao(produto)}}>
    <div className="menu-dock assisted">
     {chamada.message&&<p role={chamada.kind==='error'?'alert':'status'}>{chamada.message}</p>}
     <button className="house-action" onClick={()=>callWaiter()} disabled={chamada.kind==='pending'}><Icone name="bell"/>{chamada.kind==='pending'?'Chamando…':'Chamar garçom'}</button>
    </div>
    {selecionado&&<CaixaDeDialogo className="menu-dialog consultation" label={'Detalhes de '+selecionado.name} onClose={()=>definirSelecao(null)}>
     <Details menu={menu} product={selecionado} call={chamada} onClose={()=>definirSelecao(null)} onCall={()=>callWaiter(selecionado)}/>
    </CaixaDeDialogo>}
  </LivroDoCardapio>
 );
}

export { ConsultaDoCardapio as default };

function Details({menu,product: produto,call: chamada,onClose: aoFechar,onCall}){
 const foto=imagemIlustrativaDoProduto(produto);
 const reviewed=produto.food_info_reviewed===true||Number(produto.food_info_reviewed)===1;
 return <section className="ks-menu-details"><button type="button" className="ks-menu-details-close" onClick={aoFechar} aria-label="Fechar detalhes">×</button>{foto?<img src={foto} alt={apenasIlustrativa(produto)?'Imagem ilustrativa de '+produto.name:'Imagem de '+produto.name}/>:<div aria-hidden="true" className="house-check"/>}<div className="ks-menu-details-body"><small>{produto.category||'Cardápio'}{apenasIlustrativa(produto)&&' · Imagem ilustrativa'}</small><h2>{produto.name}</h2><PrecosDoCardapio menu={menu} product={produto}/>{produto.description&&produto.description!==produto.ingredients&&<p>{produto.description}</p>}<dl><div><dt>Ingredientes</dt><dd>{produto.ingredients||'Não informado neste cardápio.'}</dd></div><div><dt>Alérgenos</dt><dd>{produto.allergens||'Não informado neste cardápio.'}</dd></div></dl>{!reviewed&&<p className="ks-menu-food-note">Confirme informações alimentares diretamente com a equipe antes de pedir.</p>}{chamada.message&&<p role="status" className={'ks-menu-details-call '+chamada.kind}>{chamada.message}</p>}<button type="button" className="house-action" onClick={onCall} disabled={chamada.kind==='pending'}>{chamada.kind==='pending'?'Chamando a equipe…':'Chamar garçom'}</button></div></section>;
}
