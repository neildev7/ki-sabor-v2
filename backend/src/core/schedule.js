function estaNoHorario(agora, windows=[], timeZone='America/Sao_Paulo') {
  const partes=new Intl.DateTimeFormat('en-US',{timeZone,weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(new Date(agora));
  const val=Object.fromEntries(partes.map(x=>[x.type,x.value]));
  const dayMap={Sun:0,Mon:1,Tue:2,Wed:3,Thu:4,Fri:5,Sat:6};
  const dia=dayMap[val.weekday], minutos=Number(val.hour)%24*60+Number(val.minute);
  for (const w of windows) {
    const iniciar=hm(w.open), end=hm(w.close);
    if (w.day===dia && iniciar<=end && minutos>=iniciar && minutos<end) return true;
    if (iniciar>end) {
      if (w.day===dia && minutos>=iniciar) return true;
      if (((w.day+1)%7)===dia && minutos<end) return true;
    }
  }
  return false;
}

export { estaNoHorario as isWithinSchedule };
function hm(v){const [h,m]=String(v).split(':').map(Number);return h*60+m;}
