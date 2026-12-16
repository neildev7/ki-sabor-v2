export function minutesSince(value, now) {
  const start = value ? new Date(value).getTime() : NaN;
  return Number.isFinite(start) ? Math.max(0,Math.floor((now.getTime()-start)/60000)) : 0;
}

export function waitLabel(minutes) {
  if (minutes < 60) return minutes+' min';
  const hours = Math.floor(minutes/60);
  if (hours < 24) return hours+'h'+String(minutes%60).padStart(2,'0');
  return Math.floor(hours/24)+'d '+hours%24+'h';
}

export function callTime(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const day = date.toDateString() === new Date().toDateString() ? '' :
    date.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})+' ';
  return day+date.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
}
