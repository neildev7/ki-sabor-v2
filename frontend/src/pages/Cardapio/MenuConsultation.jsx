import {useState} from 'react';
import api from '../../services/api';
import {illustrativeProductImage,illustrativeOnly} from '../../lib/productImages.js';
import {MenuBook,MenuPrices} from './MenuBook';
import {Dialog,Icon} from '../../components/House';

export default function MenuConsultation({menu,loading,error,onRetry,tableNumber,session}){
 const [selected,setSelected]=useState(null),[call,setCall]=useState({kind:'',message:''});
 async function callWaiter(product){
  if(!session){setCall({kind:'error',message:'Não foi possível identificar a mesa. Abra novamente o QR da mesa.'});return;}
  setCall({kind:'pending',message:'Chamando a equipe…'});
  try{const {data}=await api.post('/public/call',{reason:(product?'Pedido sobre '+product.name:'Atendimento na mesa').slice(0,160)},{headers:{'X-Table-Session':session}});setCall({kind:'success',message:data.existing?'A equipe já foi avisada desta mesa.':'Pronto! O garçom foi chamado para sua mesa.'});}catch(e){setCall({kind:'error',message:e.message||'Não foi possível chamar a equipe. Tente novamente.'});}
 }
 return <MenuBook menu={menu} tableNumber={tableNumber} assisted loading={loading} error={error} onRetry={onRetry}
   onSelect={product=>{if(call.kind!=='pending')setCall({kind:'',message:''});setSelected(product)}}>
   <div className="menu-dock assisted">
    {call.message&&<p role={call.kind==='error'?'alert':'status'}>{call.message}</p>}
    <button className="house-action" onClick={()=>callWaiter()} disabled={call.kind==='pending'}><Icon name="bell"/>{call.kind==='pending'?'Chamando…':'Chamar garçom'}</button>
   </div>
   {selected&&<Dialog className="menu-dialog consultation" label={'Detalhes de '+selected.name} onClose={()=>setSelected(null)}>
    <Details menu={menu} product={selected} call={call} onClose={()=>setSelected(null)} onCall={()=>callWaiter(selected)}/>
   </Dialog>}
 </MenuBook>;
}

function Details({menu,product,call,onClose,onCall}){
 const photo=illustrativeProductImage(product);
 const reviewed=product.food_info_reviewed===true||Number(product.food_info_reviewed)===1;
 return <section className="ks-menu-details"><button type="button" className="ks-menu-details-close" onClick={onClose} aria-label="Fechar detalhes">×</button>{photo?<img src={photo} alt={illustrativeOnly(product)?'Imagem ilustrativa de '+product.name:'Imagem de '+product.name}/>:<div aria-hidden="true" className="house-check"/>}<div className="ks-menu-details-body"><small>{product.category||'Cardápio'}{illustrativeOnly(product)&&' · Imagem ilustrativa'}</small><h2>{product.name}</h2><MenuPrices menu={menu} product={product}/>{product.description&&product.description!==product.ingredients&&<p>{product.description}</p>}<dl><div><dt>Ingredientes</dt><dd>{product.ingredients||'Não informado neste cardápio.'}</dd></div><div><dt>Alérgenos</dt><dd>{product.allergens||'Não informado neste cardápio.'}</dd></div></dl>{!reviewed&&<p className="ks-menu-food-note">Confirme informações alimentares diretamente com a equipe antes de pedir.</p>}{call.message&&<p role="status" className={'ks-menu-details-call '+call.kind}>{call.message}</p>}<button type="button" className="house-action" onClick={onCall} disabled={call.kind==='pending'}>{call.kind==='pending'?'Chamando a equipe…':'Chamar garçom'}</button></div></section>;
}
