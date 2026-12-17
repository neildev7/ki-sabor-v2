import {fail as falhar} from './errors.js';
import {decryptJson as decifrarJson, encryptJson as cifrarJson, hmac} from './security.js';

function normalizarCpf(valor){
  if(typeof valor!=='string')falhar('INVALID_CUSTOMER_CPF',400);
  const texto=valor.trim();
  if(!/^(?:\d{11}|\d{3}\.\d{3}\.\d{3}-\d{2})$/.test(texto))falhar('INVALID_CUSTOMER_CPF',400);
  const cpf=texto.replace(/\D/g,'');
  if(/^(\d)\1{10}$/.test(cpf))falhar('INVALID_CUSTOMER_CPF',400);
  for(const comprimento of [9,10]){
    const soma=cpf.slice(0,comprimento).split('').reduce((total,digito,indice)=>
      total+Number(digito)*(comprimento+1-indice),0);
    if((soma*10)%11%10!==Number(cpf[comprimento]))falhar('INVALID_CUSTOMER_CPF',400);
  }
  return cpf;
}

export function validarIdentificacaoDoPedido(dados){
  const nome=typeof dados?.customerName==='string'?dados.customerName.trim():'';
  if(nome.length<2||nome.length>120||!/[\p{L}]/u.test(nome)||/[\p{Cc}]/u.test(nome))falhar('INVALID_CUSTOMER_NAME',400);

  const informado=typeof dados.customerPhone==='string'?dados.customerPhone.trim():'';
  const telefone=informado.replace(/\D/g,'').replace(/^55(?=\d{10,11}$)/,'');
  if(!/^\+?[0-9 ().-]+$/.test(informado)||!/^([1-9]{2})(?:9\d{8}|[2-5]\d{7})$/.test(telefone)){
    falhar('INVALID_CUSTOMER_PHONE',400);
  }
  return {nome,telefone,cpf:normalizarCpf(dados.customerCpf)};
}

export function protegerCpfNaIdempotencia(dados,segredo){
  if(!Object.hasOwn(dados,'customerCpf'))return dados;
  const cpf=typeof dados.customerCpf==='string'?dados.customerCpf:'';
  return {...dados,customerCpf:hmac('order-cpf:'+cpf,segredo)};
}

const validadeEmMs=30*60_000;

export function prepararIdentificacaoParaMesa(dados,chave,agora=Date.now()){
  const identificacao=validarIdentificacaoDoPedido(dados);
  return cifrarJson({finalidade:'DINE_IN',venceEm:agora+validadeEmMs,identificacao},chave);
}

export function lerIdentificacaoParaMesa(token,chave,chaveAnterior,agora=Date.now()){
  let registro;
  if(typeof token==='string'&&token.length<=2048){
    try{registro=decifrarJson(token,chave,chaveAnterior);}catch{}
  }
  if(registro?.finalidade!=='DINE_IN'||!Number.isSafeInteger(registro.venceEm)||registro.venceEm<=agora)falhar('DINE_CONTACT_EXPIRED',409);
  return registro.identificacao;
}
