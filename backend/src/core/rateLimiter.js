class LimitadorEmMemoria {
  constructor({windowMs=60_000,limit=60,maxKeys=5000}={}){this.windowMs=windowMs;this.limit=limit;this.maxKeys=maxKeys;this.map=new Map();}
  reset(chave){this.map.delete(String(chave||'unknown'));}
  hit(chave,agora=Date.now()){
    const k=String(chave||'unknown'); let e=this.map.get(k);
    if(!e||agora>=e.resetAt)e={count:0,resetAt:agora+this.windowMs}; e.count++; this.map.delete(k); this.map.set(k,e);
    while(this.map.size>this.maxKeys)this.map.delete(this.map.keys().next().value);
    return {allowed:e.count<=this.limit,remaining:Math.max(0,this.limit-e.count),resetAt:e.resetAt};
  }
}

export { LimitadorEmMemoria as MemoryLimiter };
