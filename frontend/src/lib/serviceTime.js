export function minutesSince(valor, agora) {
  const iniciar = valor ? new Date(valor).getTime() : NaN;
  return Number.isFinite(iniciar) ? Math.max(0,Math.floor((agora.getTime()-iniciar)/60000)) : 0;
}

export function waitLabel(minutos) {
  if (minutos < 60) return minutos+' min';
  const horas = Math.floor(minutos/60);
  if (horas < 24) return horas+'h'+String(minutos%60).padStart(2,'0');
  return Math.floor(horas/24)+'d '+horas%24+'h';
}

export function callTime(valor) {
  const dataCalendario = new Date(valor);
  if (!Number.isFinite(dataCalendario.getTime())) return '';
  const dia = dataCalendario.toDateString() === new Date().toDateString() ? '' :
    dataCalendario.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})+' ';
  return dia+dataCalendario.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
}
