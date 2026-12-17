function converterReaisEmCentavos(valor) {
  const bruto=String(valor??'').trim().replace(/\s/g,'');
  if(!bruto)return 0;
  if(!/^[+-]?[0-9.,]+$/.test(bruto))return NaN;
  const negative=bruto.startsWith('-');
  const corpo=bruto.replace(/^[+-]/,'');
  const lastComma=corpo.lastIndexOf(','),lastDot=corpo.lastIndexOf('.');
  let decimal='',integer=corpo;
  if(lastComma>=0&&lastDot>=0){
    const pos=Math.max(lastComma,lastDot);
    decimal=corpo.slice(pos+1);
    integer=corpo.slice(0,pos).replace(/[.,]/g,'');
  }else if(lastComma>=0||lastDot>=0){
    const pos=Math.max(lastComma,lastDot),tail=corpo.slice(pos+1),head=corpo.slice(0,pos);
    if(tail.length<=2){decimal=tail;integer=head.replace(/[.,]/g,'');}
    else integer=corpo.replace(/[.,]/g,'');
  }
  integer=integer.replace(/[.,]/g,'')||'0';
  if(!/^\d+$/.test(integer)||!/^\d{0,2}$/.test(decimal))return NaN;
  const centavos=Number(integer)*100+Number((decimal+'00').slice(0,2));
  return negative?-centavos:centavos;
}

export { converterReaisEmCentavos as parseMoneyToCents };

export function formatMoney(centavos){
  return new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(centavos||0)/100);
}
