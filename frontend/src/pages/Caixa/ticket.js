const formatarReais=c=>(Number(c)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}).replace(/\u00a0/g,' ');
export { formatarReais as money };
const metodo={PIX:'Pix',CASH:'Dinheiro',CARD:'Cartão',OTHER:'Outro'};
export { metodo as method };

function linhasDoComprovante(venda, posto, largura, copiar) {
 const columns=largura===58?32:44;
 const lines=[];
 const clean=s=>String(s).normalize('NFC').replace(/[^\x20-\xff]/g,' ');
 const linha=(a,b='')=>{
   const titulo=clean(a),valor=clean(b);
   if(titulo.length+valor.length>=columns&&valor){linha(titulo);linha('',valor);return;}
   if(titulo.length>columns){let split=titulo.lastIndexOf(' ',columns);if(split<1)split=columns; linha(titulo.slice(0,split));linha(titulo.slice(split).trimStart());return;}
   lines.push(valor?titulo.padEnd(columns-valor.length)+valor:titulo);
 };
 const center=s=>lines.push(' '.repeat(Math.max(0,Math.floor((columns-s.length)/2)))+s);
 const rule=()=>lines.push('-'.repeat(columns));
 center('KI-SABOR CHIQUINHO');
 center('Lorena, SP');
 center('COMPROVANTE NÃO FISCAL');
 center(copiar);
 rule();
 linha(posto,'#'+venda.id);
 linha(new Date(venda.createdAt).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}));
 if(venda.tables.length)linha('Mesa '+venda.tables.join(', '));
 rule();
 for(const i of venda.items){
   linha(i.name);
   linha(i.qty+' x '+formatarReais(i.unit),formatarReais(i.total));
 }
 rule();
 const subtotal=venda.items.reduce((soma,i)=>soma+i.total,0);
 linha('Consumo',formatarReais(subtotal));
 if(venda.delivery&&venda.total>subtotal)linha('Entrega',formatarReais(venda.total-subtotal));
 if(venda.tables.length)linha('Serviço opcional (10%)',formatarReais(venda.service));
 linha('TOTAL',formatarReais(venda.total));
 for(const p of venda.payments)linha(metodo[p.method]||p.method,formatarReais(p.amount));
 rule();
 center('Não substitui a NFC-e');
 return lines;
}

export { linhasDoComprovante as receiptLines };

// O PDF da bobina codifica o conteúdo em hexadecimal WinAnsi.
function gerarPdfDoComprovante(lines, largura) {
 const paper=largura*72/25.4, tamanho=largura===58?7:7.6;
 const margin=((paper-(largura===58?32:44)*tamanho*0.6)/2).toFixed(2);
 const chunks=[];
 for(let i=0;i<lines.length;i+=100)chunks.push(lines.slice(i,i+100));
 const objects=['<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Count '+chunks.length+' /Kids ['+chunks.map((_,i)=>(4+2*i)+' 0 R').join(' ')+'] >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>'];
 for(const pagina of chunks){
  const h=pagina.length*11+32;
  const stream='BT /F1 '+tamanho+' Tf 11 TL '+margin+' '+(h-18)+' Td\n'+pagina.map(l=>'<'+[...l].map(c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('')+'> Tj T*').join('\n')+'\nET\n';
  objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+paper.toFixed(2)+' '+h+'] /Resources << /Font << /F1 3 0 R >> >> /Contents '+(objects.length+2)+' 0 R >>',
   '<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');
 }
 let pdf='%PDF-1.4\n',offsets=[];
 objects.forEach((obj,i)=>{offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n'});
 const iniciar=pdf.length;
 pdf+='xref\n0 '+(objects.length+1)+'\n0000000000 65535 f \n'+offsets.map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('');
 pdf+='trailer\n<< /Size '+(objects.length+1)+' /Root 1 0 R >>\nstartxref\n'+iniciar+'\n%%EOF\n';
 return new Blob([pdf],{type:'application/pdf'});
}

export { gerarPdfDoComprovante as ticketPDF };
