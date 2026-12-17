import { fail as falhar } from './errors.js';

function normalizarItemDoPedido(fonte) {
  if(!fonte||typeof fonte!=='object'||Array.isArray(fonte))falhar('INVALID_INPUT',400);
  if(!Array.isArray(fonte.flavorIds)||fonte.flavorIds.length<1||fonte.flavorIds.length>4)falhar('INVALID_INPUT',400);
  const ids=fonte.flavorIds.map(Number);
  if(ids.some(id=>!Number.isInteger(id)||id<=0)||new Set(ids).size!==ids.length)falhar('INVALID_INPUT',400);
  const codigoTamanho=String(fonte.sizeCode||'').trim().toUpperCase();
  if(!codigoTamanho||codigoTamanho.length>30||!/^[A-Z0-9._-]+$/.test(codigoTamanho))falhar('INVALID_INPUT',400);
  const quantidade=Number(fonte.quantity??1);
  if(!Number.isInteger(quantidade)||quantidade<1||quantidade>20)falhar('INVALID_INPUT',400);
  const bordaId=fonte.crustId==null||fonte.crustId===''?null:Number(fonte.crustId);
  if(bordaId!==null&&(!Number.isInteger(bordaId)||bordaId<=0))falhar('INVALID_INPUT',400);
  const rawSlices=fonte.sliceCounts;
  let quantidadesDeFatias=null;
  if(rawSlices!==undefined&&rawSlices!==null){
    if(!Array.isArray(rawSlices)||rawSlices.length!==ids.length)falhar('INVALID_INPUT',400);
    quantidadesDeFatias=rawSlices.map(Number);
    if(quantidadesDeFatias.some(n=>!Number.isInteger(n)||n<1||n>32))falhar('INVALID_INPUT',400);
  }
  // Pedidos antigos com até 2 sabores continuam compatíveis.
  if(ids.length>2&&!quantidadesDeFatias)falhar('INVALID_INPUT',400);
  const momentoDeServir=String(fonte.serviceTiming??'WITH_PIZZA').trim().toUpperCase();
  if(!['NOW','WITH_PIZZA'].includes(momentoDeServir))falhar('INVALID_INPUT',400);
  return {ids,sizeCode: codigoTamanho,quantity: quantidade,notes:String(fonte.notes||'').slice(0,300),crustId: bordaId,sliceCounts: quantidadesDeFatias,serviceTiming: momentoDeServir};
}

export { normalizarItemDoPedido as normalizeOrderItemInput };
