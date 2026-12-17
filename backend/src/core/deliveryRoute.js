import { fail as falhar } from './errors.js';

function normalizarMetricasDaRota(rota) {
  const distanceMeters=Number(rota?.distanceMeters);
  const match=String(rota?.duration||'').match(/^([0-9]+(?:\.[0-9]+)?)s$/);
  const duracaoEmSegundos=match?Math.ceil(Number(match[1])):NaN;
  if(!Number.isFinite(distanceMeters)||distanceMeters<=0||!Number.isInteger(distanceMeters)||!Number.isFinite(duracaoEmSegundos)||duracaoEmSegundos<=0)falhar('INVALID_QUOTE',503);
  return {distanceMeters,durationSeconds: duracaoEmSegundos};
}

export { normalizarMetricasDaRota as normalizeRouteMetrics };
