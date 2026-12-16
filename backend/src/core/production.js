import { fail } from './errors.js';
export function productionPlan(flavors){
  if(!Array.isArray(flavors)||!flavors.length)fail('INVALID_INPUT',400);
  const stations=[...new Set(flavors.map(x=>x.station))];
  if(stations.some(x=>!['KITCHEN','PIZZAIOLO','BAR'].includes(x))||stations.length!==1)fail('HALF_HALF_INCOMPATIBLE',409);
  const makeStation=stations[0];
  const needsPrep=makeStation==='PIZZAIOLO'&&flavors.some(x=>!!x.requires_prep);
  return{makeStation,needsPrep,prepStation:needsPrep?'KITCHEN':null};
}
