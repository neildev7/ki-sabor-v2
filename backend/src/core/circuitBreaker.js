export class CircuitBreaker {
  constructor({threshold=3,cooldownMs=30_000}={}){this.threshold=threshold;this.cooldownMs=cooldownMs;this.failures=0;this.openedAt=null;}
  canCall(now=Date.now()){if(this.openedAt===null)return true;if(now-this.openedAt>=this.cooldownMs){this.openedAt=null;this.failures=0;return true}return false}
  success(){this.failures=0;this.openedAt=null}
  failure(now=Date.now()){this.failures++;if(this.failures>=this.threshold)this.openedAt=now}
  state(now=Date.now()){return this.canCall(now)?'CLOSED':'OPEN'}
}
