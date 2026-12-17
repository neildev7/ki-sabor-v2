import './ServiceLine.css';

export const feeFor=(subtotal,habilitado)=>habilitado?Math.round(subtotal/10):0;
const formatarReais=c=>(c/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});

export default function ServiceLine({subtotal,enabled: habilitado,busy: ocupado,onChange: aoAlterar}){
 return (
  <div className="bill-service">
   <div><span>Consumo</span><strong>{formatarReais(subtotal)}</strong></div>
   <div><span>Serviço opcional (10%)</span><strong>{formatarReais(feeFor(subtotal,habilitado))}</strong></div>
   <button type="button" disabled={ocupado} onClick={()=>aoAlterar(!habilitado)}>
    {habilitado?'Retirar os 10%':'Incluir os 10%'}
   </button>
  </div>
 );
}
