import { fail as falhar } from './errors.js';

export const REGISTER_CODES=Object.freeze(['LOWER','UPPER','FRONT']);

function postoDaRequisicao(requisicao) {
  const codigo=requisicao.headers['x-ks-register'];
  if(!REGISTER_CODES.includes(codigo))falhar('REGISTER_REQUIRED',400);
  return codigo;
}

export { postoDaRequisicao as registerOf };

function conferirTurno(turno, esperado) {
  if(!turno)falhar('CASH_SHIFT_REQUIRED',409);
  if(esperado!=null && String(esperado)!==String(turno.id))falhar('SHIFT_CHANGED',409);
}

export { conferirTurno as checkShift };

function validarPostoDoPedido(pedidos, caixa) {
  if(!pedidos.length||pedidos.some(o=>(o.table_id==null?'FRONT':o.floor)!==caixa))falhar('WRONG_REGISTER',409);
}

export { validarPostoDoPedido as assertOrderDesk };

function somenteCaixaDaFrente(requisicao, resposta, proximo) {
  if(requisicao.user.role==='CASHIER' && postoDaRequisicao(requisicao)!=='FRONT')return falhar('WRONG_REGISTER',403);
  proximo();
}

export { somenteCaixaDaFrente as frontDeskOnly };

function podeOperarEstacao(papel, estacao) {
  return papel==='MANAGER'||(papel==='CASHIER'?estacao==='BAR':papel===estacao);
}

export { podeOperarEstacao as canRunStation };
