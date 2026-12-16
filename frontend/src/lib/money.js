export function parseMoneyToCents(value){
  const raw=String(value??'').trim().replace(/\s/g,'');
  if(!raw)return 0;
  if(!/^[+-]?[0-9.,]+$/.test(raw))return NaN;
  const negative=raw.startsWith('-');
  const body=raw.replace(/^[+-]/,'');
  const lastComma=body.lastIndexOf(','),lastDot=body.lastIndexOf('.');
  let decimal='',integer=body;
  if(lastComma>=0&&lastDot>=0){
    const pos=Math.max(lastComma,lastDot);
    decimal=body.slice(pos+1);
    integer=body.slice(0,pos).replace(/[.,]/g,'');
  }else if(lastComma>=0||lastDot>=0){
    const pos=Math.max(lastComma,lastDot),tail=body.slice(pos+1),head=body.slice(0,pos);
    if(tail.length<=2){decimal=tail;integer=head.replace(/[.,]/g,'');}
    else integer=body.replace(/[.,]/g,'');
  }
  integer=integer.replace(/[.,]/g,'')||'0';
  if(!/^\d+$/.test(integer)||!/^\d{0,2}$/.test(decimal))return NaN;
  const cents=Number(integer)*100+Number((decimal+'00').slice(0,2));
  return negative?-cents:cents;
}

export function formatMoney(cents){
  return new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(cents||0)/100);
}
