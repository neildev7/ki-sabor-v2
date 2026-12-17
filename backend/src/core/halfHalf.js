import { fail as falhar } from './errors.js';

function validarDivisaoDeSabores(sabores) {
  if(!Array.isArray(sabores)||sabores.length<2)return;
  if(sabores.some(f=>!Number(f.half_half_enabled)))falhar('HALF_HALF_INCOMPATIBLE',409);
}

export { validarDivisaoDeSabores as assertHalfHalfEnabled };
