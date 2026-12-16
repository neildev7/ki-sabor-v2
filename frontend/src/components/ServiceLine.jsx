import './ServiceLine.css';

export const feeFor=(subtotal,enabled)=>enabled?Math.round(subtotal/10):0;
const money=c=>(c/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});

export default function ServiceLine({subtotal,enabled,busy,onChange}){
 return <div className="bill-service">
  <div><span>Consumo</span><strong>{money(subtotal)}</strong></div>
  <div><span>Serviço opcional (10%)</span><strong>{money(feeFor(subtotal,enabled))}</strong></div>
  <button type="button" disabled={busy} onClick={()=>onChange(!enabled)}>
   {enabled?'Retirar os 10%':'Incluir os 10%'}
  </button>
 </div>;
}
