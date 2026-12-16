import { fail } from './errors.js';
import { assertCents } from './money.js';
export function computePizzaPrice({flavors,sizeCode,sizesByFlavor,quantity=1,crustCents=0,discountCents=0}) {
  if (!Array.isArray(flavors) || flavors.length<1 || flavors.length>4) fail('INVALID_INPUT',400);
  if (!Number.isInteger(quantity) || quantity<1 || quantity>20) fail('INVALID_INPUT',400);
  const types=new Set(flavors.map(f=>f.kind));
  if (types.size>1) fail('HALF_HALF_INCOMPATIBLE',409);
  const bases=flavors.map(f=>assertCents(f.basePriceCents));
  const extras=flavors.map(f=> {
    const entry=sizesByFlavor?.[String(f.id)]?.[sizeCode] ?? sizesByFlavor?.global?.[sizeCode];
    if (!entry || entry.available===false) fail('SIZE_UNAVAILABLE',409);
    return assertCents(entry.extraCents ?? 0);
  });
  const pizza=Math.max(...bases.map((base,i)=>base+extras[i]))-assertCents(discountCents);
  const unit=assertCents(pizza,1)+assertCents(crustCents);
  return {unitCents:unit,totalCents:unit*quantity};
}
export function computeOrderTotal(items,deliveryFeeCents=0) {
  if (!Array.isArray(items)||items.length===0) fail('INVALID_INPUT',400);
  return items.reduce((sum,i)=>sum+assertCents(i.totalCents),0)+assertCents(deliveryFeeCents);
}
