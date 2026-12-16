import {fail} from './errors.js';

const cities = new Map([['lorena', 'Lorena'], ['canas', 'Canas']]);

export function serviceCity(address) {
  const city = cities.get(String(address?.localidade || '').trim().toLowerCase());
  if (!city || String(address.uf).trim().toUpperCase() !== 'SP') fail('DELIVERY_CITY', 409);
  return city;
}

export function streetAtCep(address, suppliedStreet) {
  const official = String(address.logradouro || '').trim();
  if (official) return official;
  const street = String(suppliedStreet || '').trim();
  if (!/^[\p{L}\p{N} .'-]{3,100}$/u.test(street)) fail('DELIVERY_STREET_REQUIRED', 409);
  return street;
}
