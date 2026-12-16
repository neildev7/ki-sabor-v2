import {normalizeRouteMetrics} from './deliveryRoute.js';

export async function courierRoute(env,addresses,request=fetch){
  if(!env.googleRoutesKey || !env.deliveryOrigin || !addresses.length || addresses.length>3)return {available:false};
  const stops=addresses.map(a=>a.street && a.number && a.city ?
    [a.street,a.number,a.neighborhood,a.city,a.state,a.cep,'Brasil'].filter(Boolean).join(', ') : '');
  if(stops.includes(''))return {available:false};
  try{
    const response=await request('https://routes.googleapis.com/directions/v2:computeRoutes',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(6500),
      headers:{'Content-Type':'application/json','X-Goog-Api-Key':env.googleRoutesKey,
        'X-Goog-FieldMask':'routes.distanceMeters,routes.duration'},
      body:JSON.stringify({origin:{address:env.deliveryOrigin},destination:{address:stops.at(-1)},
        intermediates:stops.slice(0,-1).map(address=>({address})),travelMode:'TWO_WHEELER',
        languageCode:'pt-BR',units:'METRIC'})
    });
    if(response.ok)return {available:true,...normalizeRouteMetrics((await response.json()).routes?.[0])};
  }catch{/* O motoboy ainda pode abrir o destino diretamente no Maps. */}
  return {available:false};
}
