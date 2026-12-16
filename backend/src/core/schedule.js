export function isWithinSchedule(now, windows=[], timeZone='America/Sao_Paulo') {
  const parts=new Intl.DateTimeFormat('en-US',{timeZone,weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(new Date(now));
  const val=Object.fromEntries(parts.map(x=>[x.type,x.value]));
  const dayMap={Sun:0,Mon:1,Tue:2,Wed:3,Thu:4,Fri:5,Sat:6};
  const day=dayMap[val.weekday], minutes=Number(val.hour)%24*60+Number(val.minute);
  for (const w of windows) {
    const start=hm(w.open), end=hm(w.close);
    if (w.day===day && start<=end && minutes>=start && minutes<end) return true;
    if (start>end) {
      if (w.day===day && minutes>=start) return true;
      if (((w.day+1)%7)===day && minutes<end) return true;
    }
  }
  return false;
}
function hm(v){const [h,m]=String(v).split(':').map(Number);return h*60+m;}
