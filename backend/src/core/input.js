import { fail as falhar } from './errors.js';

function comoObjeto(valor) {
  return valor&&typeof valor==='object'&&!Array.isArray(valor)?valor:{};
}

export { comoObjeto as asObject };

function inteiroPositivo(valor) {
  const n=Number(valor);
  if(!Number.isInteger(n)||n<=0)falhar('INVALID_INPUT',400);
  return n;
}

export { inteiroPositivo as positiveInteger };

export function oneOf(valor,permitido){
  if(!Array.isArray(permitido)||!permitido.includes(valor))falhar('INVALID_INPUT',400);
  return valor;
}
