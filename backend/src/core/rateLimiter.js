export class MemoryLimiter {
  constructor({windowMs=60_000,limit=60,maxKeys=5000}={}){this.windowMs=windowMs;this.limit=limit;this.maxKeys=maxKeys;this.map=new Map();}
  reset(key){this.map.delete(String(key||'unknown'));}
  hit(key,now=Date.now()){
    const k=String(key||'unknown'); let e=this.map.get(k);
    if(!e||now>=e.resetAt)e={count:0,resetAt:now+this.windowMs}; e.count++; this.map.delete(k); this.map.set(k,e);
    while(this.map.size>this.maxKeys)this.map.delete(this.map.keys().next().value);
    return {allowed:e.count<=this.limit,remaining:Math.max(0,this.limit-e.count),resetAt:e.resetAt};
  }
}
