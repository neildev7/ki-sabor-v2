import {normalizeRouteMetrics as normalizarMetricasDaRota} from './deliveryRoute.js';

async function rotaDoMotoboy(ambiente, addresses, solicitar=fetch) {
  if(!ambiente.googleRoutesKey || !ambiente.deliveryOrigin || !addresses.length || addresses.length>3)return {available:false};
  const paradas=addresses.map(a=>a.street && a.number && a.city ?
    [a.street,a.number,a.neighborhood,a.city,a.state,a.cep,'Brasil'].filter(Boolean).join(', ') : '');
  if(paradas.includes(''))return {available:false};
  try{
    const resposta=await solicitar('https://routes.googleapis.com/directions/v2:computeRoutes',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(6500),
      headers:{'Content-Type':'application/json','X-Goog-Api-Key':ambiente.googleRoutesKey,
        'X-Goog-FieldMask':'routes.distanceMeters,routes.duration'},
      body:JSON.stringify({origin:{address:ambiente.deliveryOrigin},destination:{address:paradas.at(-1)},
        intermediates:paradas.slice(0,-1).map(endereco=>({address: endereco})),travelMode:'TWO_WHEELER',
        languageCode:'pt-BR',units:'METRIC'})
    });
    if(resposta.ok)return {available:true,...normalizarMetricasDaRota((await resposta.json()).routes?.[0])};
  }catch{/* O motoboy ainda pode abrir o destino diretamente no Maps. */}
  return {available:false};
}

export { rotaDoMotoboy as courierRoute };
