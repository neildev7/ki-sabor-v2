class ProtecaoContraFalhas {
  constructor({threshold=3,cooldownMs=30_000}={}){this.threshold=threshold;this.cooldownMs=cooldownMs;this.failures=0;this.openedAt=null;}
  canCall(agora=Date.now()){if(this.openedAt===null)return true;if(agora-this.openedAt>=this.cooldownMs){this.openedAt=null;this.failures=0;return true}return false}
  success(){this.failures=0;this.openedAt=null}
  failure(agora=Date.now()){this.failures++;if(this.failures>=this.threshold)this.openedAt=agora}
  state(agora=Date.now()){return this.canCall(agora)?'CLOSED':'OPEN';}
}

export { ProtecaoContraFalhas as CircuitBreaker };
