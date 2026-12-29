import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {documentDetail} from './receiptDocuments.js';

const script=fileURLToPath(new URL('../../scripts/print-conference.ps1',import.meta.url));
const money=c=>(Number(c||0)/100).toFixed(2).replace('.',',');

export function conferenceText(sale){
 const width=42,center=s=>' '.repeat(Math.max(0,Math.floor((width-s.length)/2)))+s;
 const rule='-'.repeat(width),right=(label,value)=>label+' '.repeat(Math.max(1,width-label.length-value.length))+value;
 const lines=[center('PIZZARIA KI-SABOR'),center('CNPJ: 04.731.456/0001-82'),center('Avenida Marechal Argolo, 686'),center('Vila Santa Edwiges, Lorena, SP'),center('CEP: 12604-440'),center('(12) 93500-2879'),' ',center('NAO E DOCUMENTO FISCAL'),rule,center('CONFERENCIA - VENDA '+sale.id),rule];
 if(sale.tables.length)lines.push(center('Mesa '+sale.tables.join(', ')),rule);
 for(const item of sale.items){lines.push(item.name,right(item.qty+' UN x '+money(item.unit),money(item.total)));}
 const subtotal=sale.items.reduce((a,i)=>a+i.total,0);
 lines.push(rule,right('Sub Total R$',money(subtotal)));
 if(sale.delivery&&sale.total>subtotal)lines.push(right('Entrega',money(sale.total-subtotal)));
 if(sale.service)lines.push(right('Servico',money(sale.service)));
 lines.push(right('TOTAL R$',money(sale.total)),rule,center('NAO E DOCUMENTO FISCAL'),center(new Date(sale.createdAt).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})),center('Obrigado, volte sempre!'),' ',' ');
 return lines.join('\n');
}

export async function printConference(id,register){
 const {sale}=await documentDetail(id,register);
 const printer=process.env.KS_PRINTER_NAME||'PRINTID';
 if(process.platform!=='win32')return {printed:false,message:'Impressão direta requer o Windows com a impressora instalada.'};
 return new Promise(resolve=>{
  const child=spawn('powershell.exe',['-NoProfile','-NonInteractive','-File',script],{windowsHide:true,env:{...process.env,KS_PRINTER_NAME:printer},stdio:['pipe','ignore','pipe']});
  let done=false;const finish=result=>{if(!done){done=true;clearTimeout(timer);resolve(result)}};
  const timer=setTimeout(()=>{child.kill();finish({printed:false,message:'A impressora não respondeu a tempo. Confira a fila antes de reimprimir.'})},15000);
  child.on('error',()=>finish({printed:false,message:'Não foi possível iniciar a impressão no Windows.'}));
  child.on('close',code=>finish(code===0?{printed:true}:{printed:false,message:'Falha ao enviar para '+printer+'. Confira o nome e a fila da impressora.'}));
  child.stdin.on('error',()=>{});child.stdin.end(conferenceText(sale),'utf8');
 });
}
