import { fail as falhar } from './errors.js';

function parseDay(dia) {
  if (typeof dia !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dia)) falhar('INVALID_INPUT', 400);
  const dataCalendario = new Date(`${dia}T00:00:00.000Z`);
  if (Number.isNaN(dataCalendario.getTime()) || dataCalendario.toISOString().slice(0, 10) !== dia) falhar('INVALID_INPUT', 400);
  return dataCalendario;
}
function asDay(dataCalendario) { return dataCalendario.toISOString().slice(0, 10); }
function addDays(dataCalendario, delta) { return new Date(dataCalendario.getTime() + delta * 86400_000); }

// As datas usam os limites do dia civil e a referência fornecida pelo banco.
function periodoDoRelatorio({ period = 'today', from: origem, to: destino } = {}, today) {
  const atual = parseDay(today);
  let iniciar, end;
  switch (period) {
    case 'today': iniciar = atual; end = atual; break;
    case 'yesterday': iniciar = end = addDays(atual, -1); break;
    case 'week': {
      const weekDay = (atual.getUTCDay() + 6) % 7;
      iniciar = addDays(atual, -weekDay); end = atual; break;
    }
    case 'month': iniciar = new Date(Date.UTC(atual.getUTCFullYear(), atual.getUTCMonth(), 1)); end = atual; break;
    case 'custom': iniciar = parseDay(origem); end = parseDay(destino); break;
    default: falhar('INVALID_INPUT', 400);
  }
  const span = Math.round((end - iniciar) / 86400_000) + 1;
  if (span < 1 || span > 90) falhar('INVALID_INPUT', 400);
  return {
    period, from: asDay(iniciar), to: asDay(end),
    previousFrom: asDay(addDays(iniciar, -span)),
    previousTo: asDay(addDays(iniciar, -1)),
  };
}

export { periodoDoRelatorio as reportPeriod };
