import { fail as falhar } from './errors.js';
import { assertCents as validarCentavos } from './money.js';

function calcularPrecoDaPizza(
  {flavors: sabores,sizeCode: codigoTamanho,sizesByFlavor,quantity: quantidade=1,crustCents=0,discountCents: descontoEmCentavos=0}
) {
  if (!Array.isArray(sabores) || sabores.length<1 || sabores.length>4) falhar('INVALID_INPUT',400);
  if (!Number.isInteger(quantidade) || quantidade<1 || quantidade>20) falhar('INVALID_INPUT',400);
  const types=new Set(sabores.map(f=>f.kind));
  if (types.size>1) falhar('HALF_HALF_INCOMPATIBLE',409);
  const bases=sabores.map(f=>validarCentavos(f.basePriceCents));
  const extras=sabores.map(f=> {
    const entrada=sizesByFlavor?.[String(f.id)]?.[codigoTamanho] ?? sizesByFlavor?.global?.[codigoTamanho];
    if (!entrada || entrada.available===false) falhar('SIZE_UNAVAILABLE',409);
    return validarCentavos(entrada.extraCents ?? 0);
  });
  const pizza=Math.max(...bases.map((base,i)=>base+extras[i]))-validarCentavos(descontoEmCentavos);
  const unidade=validarCentavos(pizza,1)+validarCentavos(crustCents);
  return {unitCents:unidade,totalCents:unidade*quantidade};
}

export { calcularPrecoDaPizza as computePizzaPrice };

function calcularTotalDoPedido(itens, deliveryFeeCents=0) {
  if (!Array.isArray(itens)||itens.length===0) falhar('INVALID_INPUT',400);
  return itens.reduce((soma,i)=>soma+validarCentavos(i.totalCents),0)+validarCentavos(deliveryFeeCents);
}

export { calcularTotalDoPedido as computeOrderTotal };
