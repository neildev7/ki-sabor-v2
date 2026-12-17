import { fail as falhar } from './errors.js';
export function toCents(valor) {
  if (Number.isInteger(valor)) return valor;
  if (typeof valor === 'string' && /^\d+(?:[.,]\d{1,2})?$/.test(valor.trim())) {
    const [i, f=''] = valor.replace(',', '.').split('.');
    return Number(i) * 100 + Number((f + '00').slice(0,2));
  }
  falhar('INVALID_INPUT', 400);
}

function validarCentavos(valor, min=0, max=10_000_000) {
  if (!Number.isInteger(valor) || valor < min || valor > max) falhar('INVALID_INPUT',400);
  return valor;
}

export { validarCentavos as assertCents };
