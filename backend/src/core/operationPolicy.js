export function deliveryConfigurationReady(operation,googleRoutesKey){
  return !!operation?.pauseDelivery || !!String(googleRoutesKey||'').trim();
}
