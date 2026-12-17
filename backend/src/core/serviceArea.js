import {fail as falhar} from './errors.js';

const cities = new Map([['lorena', 'Lorena'], ['canas', 'Canas']]);

function cidadeAtendida(endereco) {
  const cidade = cities.get(String(endereco?.localidade || '').trim().toLowerCase());
  if (!cidade || String(endereco.uf).trim().toUpperCase() !== 'SP') falhar('DELIVERY_CITY', 409);
  return cidade;
}

export { cidadeAtendida as serviceCity };

function ruaDoCep(endereco, suppliedStreet) {
  const official = String(endereco.logradouro || '').trim();
  if (official) return official;
  const rua = String(suppliedStreet || '').trim();
  if (!/^[\p{L}\p{N} .'-]{3,100}$/u.test(rua)) falhar('DELIVERY_STREET_REQUIRED', 409);
  return rua;
}

export { ruaDoCep as streetAtCep };
