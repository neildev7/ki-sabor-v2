import {useState,useNavigate} from 'react';
import {illustrativeProductImage as imagemIlustrativaDoProduto,illustrativeOnly as apenasIlustrativa} from '../../lib/productImages.js';
import {MenuBook as LivroDoCardapio,MenuPrices as PrecosDoCardapio} from './MenuBook';
import {Dialog as CaixaDeDialogo,Icon as Icone} from '../../components/House';

function ConsultaDoCardapio(
 {menu,loading: carregando,error: erro,onRetry: aoTentarNovamente,tableNumber: numeroMesa,session: sessao}
) {
 const navegar=useNavigate();
 const [selecionado,definirSelecao]=useState(null);
 function pedirPeloCelular(){
  navegar(`/cardapio?modo=celular`,{replace:true});
 }
 return (
  <LivroDoCardapio menu={menu} tableNumber={numeroMesa} assisted loading={carregando} error={erro} onRetry={aoTentarNovamente}
    onSelect={definirSelecao}>
    <div className="menu-dock assisted">
     <p className="menu-consult-notice" role="status"><strong>Cardápio Digital — somente consulta.</strong> Veja os produtos, preços e detalhes aqui.</p>
     <button className="house-action" onClick={pedirPeloCelular}><Icone name="phone"/>Gostaria de pedir pelo celular?</button>
    </div>
    {selecionado&&<CaixaDeDialogo className="menu-dialog consultation" label={'Detalhes de '+selecionado.name} onClose={()=>definirSelecao(null)}>
     <Details menu={menu} product={selecionado} onClose={()=>definirSelecao(null)}/>
    </CaixaDeDialogo>}
  </LivroDoCardapio>
 );
}

export { ConsultaDoCardapio as default };

function Details({menu,product: produto,onClose: aoFechar}){
 const foto=imagemIlustrativaDoProduto(produto);
 const reviewed=produto.food_info_reviewed===true||Number(produto.food_info_reviewed)===1;
 return <section className="ks-menu-details"><button type="button" className="ks-menu-details-close" onClick={aoFechar} aria-label="Fechar detalhes">×</button>{foto?<img src={foto} alt={apenasIlustrativa(produto)?'Imagem ilustrativa de '+produto.name:'Imagem de '+produto.name}/>:<div aria-hidden="true" className="house-check"/>}<div className="ks-menu-details-body"><small>{produto.category||'Cardápio'}{apenasIlustrativa(produto)&&' · Imagem ilustrativa'}</small><h2>{produto.name}</h2><PrecosDoCardapio menu={menu} product={produto}/>{produto.description&&produto.description!==produto.ingredients&&<p>{produto.description}</p>}<dl><div><dt>Ingredientes</dt><dd>{produto.ingredients||'Não informado neste cardápio.'}</dd></div><div><dt>Alérgenos</dt><dd>{produto.allergens||'Não informado neste cardápio.'}</dd></div></dl>{!reviewed&&<p className="ks-menu-food-note">Confirme informações alimentares diretamente com a equipe antes de pedir.</p>}</div></section>;
}
