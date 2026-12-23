import { fail as falhar } from './errors.js';

function planejarProducao(sabores) {
  if(!Array.isArray(sabores)||!sabores.length)falhar('INVALID_INPUT',400);
  const stations=[...new Set(sabores.map(x=>x.station))];
  if(stations.some(x=>!['KITCHEN','PIZZAIOLO','CASHIER'].includes(x))||stations.length!==1)falhar('HALF_HALF_INCOMPATIBLE',409);
  const makeStation=stations[0];
  const needsPrep=makeStation==='PIZZAIOLO'&&sabores.some(x=>!!x.requires_prep);
  return{makeStation,needsPrep,prepStation:needsPrep?'KITCHEN':null};
}

export { planejarProducao as productionPlan };
