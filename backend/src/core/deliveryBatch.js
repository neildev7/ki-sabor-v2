import { fail } from './errors.js';

export function deliveryRegionKey(address) {
  const city=String(address?.city||'').trim();
  const neighborhood=String(address?.neighborhood||'').trim();
  if(!city&&!neighborhood) fail('INVALID_INPUT',409);
  return [city,neighborhood].filter(Boolean).join(' / ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').toUpperCase();
}

export function assertSameDeliveryRegion(addresses) {
  if(!Array.isArray(addresses)||!addresses.length) fail('INVALID_INPUT',400);
  const keys=addresses.map(deliveryRegionKey);
  if(new Set(keys).size!==1) fail('INVALID_INPUT',409);
  return keys[0];
}
