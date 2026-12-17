export function deliveryConfigurationReady(operacao,googleRoutesKey){
  return !!operacao?.pauseDelivery || !!String(googleRoutesKey||'').trim();
}
