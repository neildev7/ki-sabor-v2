import { fail } from './errors.js';

export function normalizeRouteMetrics(route){
  const distanceMeters=Number(route?.distanceMeters);
  const match=String(route?.duration||'').match(/^([0-9]+(?:\.[0-9]+)?)s$/);
  const durationSeconds=match?Math.ceil(Number(match[1])):NaN;
  if(!Number.isFinite(distanceMeters)||distanceMeters<=0||!Number.isInteger(distanceMeters)||!Number.isFinite(durationSeconds)||durationSeconds<=0)fail('INVALID_QUOTE',503);
  return {distanceMeters,durationSeconds};
}
