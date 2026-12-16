import { fail } from './errors.js';

export function normalizeOrderItemInput(src){
  if(!src||typeof src!=='object'||Array.isArray(src))fail('INVALID_INPUT',400);
  if(!Array.isArray(src.flavorIds)||src.flavorIds.length<1||src.flavorIds.length>4)fail('INVALID_INPUT',400);
  const ids=src.flavorIds.map(Number);
  if(ids.some(id=>!Number.isInteger(id)||id<=0)||new Set(ids).size!==ids.length)fail('INVALID_INPUT',400);
  const sizeCode=String(src.sizeCode||'').trim().toUpperCase();
  if(!sizeCode||sizeCode.length>30||!/^[A-Z0-9._-]+$/.test(sizeCode))fail('INVALID_INPUT',400);
  const quantity=Number(src.quantity??1);
  if(!Number.isInteger(quantity)||quantity<1||quantity>20)fail('INVALID_INPUT',400);
  const crustId=src.crustId==null||src.crustId===''?null:Number(src.crustId);
  if(crustId!==null&&(!Number.isInteger(crustId)||crustId<=0))fail('INVALID_INPUT',400);
  const rawSlices=src.sliceCounts;
  let sliceCounts=null;
  if(rawSlices!==undefined&&rawSlices!==null){
    if(!Array.isArray(rawSlices)||rawSlices.length!==ids.length)fail('INVALID_INPUT',400);
    sliceCounts=rawSlices.map(Number);
    if(sliceCounts.some(n=>!Number.isInteger(n)||n<1||n>32))fail('INVALID_INPUT',400);
  }
  // Pedidos antigos com até 2 sabores continuam compatíveis.
  if(ids.length>2&&!sliceCounts)fail('INVALID_INPUT',400);
  const serviceTiming=String(src.serviceTiming??'WITH_PIZZA').trim().toUpperCase();
  if(!['NOW','WITH_PIZZA'].includes(serviceTiming))fail('INVALID_INPUT',400);
  return{ids,sizeCode,quantity,notes:String(src.notes||'').slice(0,300),crustId,sliceCounts,serviceTiming};
}
