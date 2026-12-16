export const money=c=>(Number(c)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}).replace(/\u00a0/g,' ');
export const method={PIX:'Pix',CASH:'Dinheiro',CARD:'Cartão',OTHER:'Outro'};
export function receiptLines(sale,desk,width,copy){
 const columns=width===58?32:44;
 const lines=[];
 const clean=s=>String(s).normalize('NFC').replace(/[^\x20-\xff]/g,' ');
 const row=(a,b='')=>{
   const title=clean(a),value=clean(b);
   if(title.length+value.length>=columns&&value){row(title);row('',value);return;}
   if(title.length>columns){let split=title.lastIndexOf(' ',columns);if(split<1)split=columns; row(title.slice(0,split));row(title.slice(split).trimStart());return;}
   lines.push(value?title.padEnd(columns-value.length)+value:title);
 };
 const center=s=>lines.push(' '.repeat(Math.max(0,Math.floor((columns-s.length)/2)))+s);
 const rule=()=>lines.push('-'.repeat(columns));
 center('KI-SABOR CHIQUINHO');
 center('Lorena, SP');
 center('COMPROVANTE NÃO FISCAL');
 center(copy);
 rule();
 row(desk,'#'+sale.id);
 row(new Date(sale.createdAt).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}));
 if(sale.tables.length)row('Mesa '+sale.tables.join(', '));
 rule();
 for(const i of sale.items){
   row(i.name);
   row(i.qty+' x '+money(i.unit),money(i.total));
 }
 rule();
 const subtotal=sale.items.reduce((sum,i)=>sum+i.total,0);
 row('Consumo',money(subtotal));
 if(sale.delivery&&sale.total>subtotal)row('Entrega',money(sale.total-subtotal));
 if(sale.tables.length)row('Serviço opcional (10%)',money(sale.service));
 row('TOTAL',money(sale.total));
 for(const p of sale.payments)row(method[p.method]||p.method,money(p.amount));
 rule();
 center('Não substitui a NFC-e');
 return lines;
}

// PDF de recibo em rolo. As strings de conteúdo são hexadecimais em WinAnsi.
export function ticketPDF(lines,width){
 const paper=width*72/25.4, size=width===58?7:7.6;
 const margin=((paper-(width===58?32:44)*size*0.6)/2).toFixed(2);
 const chunks=[];
 for(let i=0;i<lines.length;i+=100)chunks.push(lines.slice(i,i+100));
 const objects=['<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Count '+chunks.length+' /Kids ['+chunks.map((_,i)=>(4+2*i)+' 0 R').join(' ')+'] >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>'];
 for(const page of chunks){
  const h=page.length*11+32;
  const stream='BT /F1 '+size+' Tf 11 TL '+margin+' '+(h-18)+' Td\n'+page.map(l=>'<'+[...l].map(c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('')+'> Tj T*').join('\n')+'\nET\n';
  objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+paper.toFixed(2)+' '+h+'] /Resources << /Font << /F1 3 0 R >> >> /Contents '+(objects.length+2)+' 0 R >>',
   '<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');
 }
 let pdf='%PDF-1.4\n',offsets=[];
 objects.forEach((obj,i)=>{offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n'});
 const start=pdf.length;
 pdf+='xref\n0 '+(objects.length+1)+'\n0000000000 65535 f \n'+offsets.map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('');
 pdf+='trailer\n<< /Size '+(objects.length+1)+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n';
 return new Blob([pdf],{type:'application/pdf'});
}
