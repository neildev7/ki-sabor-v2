import { fail as falhar } from './errors.js';

function chaveDaRegiaoDeEntrega(endereco) {
  const cidade=String(endereco?.city||'').trim();
  const neighborhood=String(endereco?.neighborhood||'').trim();
  if(!cidade&&!neighborhood) falhar('INVALID_INPUT',409);
  return [cidade,neighborhood].filter(Boolean).join(' / ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').toUpperCase();
}

export { chaveDaRegiaoDeEntrega as deliveryRegionKey };

function exigirMesmaRegiaoDeEntrega(addresses) {
  if(!Array.isArray(addresses)||!addresses.length) falhar('INVALID_INPUT',400);
  const chaves=addresses.map(chaveDaRegiaoDeEntrega);
  if(new Set(chaves).size!==1) falhar('INVALID_INPUT',409);
  return chaves[0];
}

export { exigirMesmaRegiaoDeEntrega as assertSameDeliveryRegion };
