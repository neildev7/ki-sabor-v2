import { fail as falhar } from './errors.js';
const DEVICE_BY_ROLE=Object.freeze({
  MANAGER:'PDV',
  CASHIER:'PDV',
  KITCHEN:'KITCHEN',
  PIZZAIOLO:'PIZZAIOLO',
  BAR:'BAR',
  EXPEDITION:'EXPEDITION',
  WAITER:'WAITER',
  DELIVERY:'DELIVERY',
  COURIER:'COURIER'
});

function validarAparelhoDoPapel(papel, deviceType) {
  const esperado=DEVICE_BY_ROLE[String(papel||'')];
  if(!esperado||String(deviceType||'')!==esperado)falhar('INVALID_INPUT',400);
  return esperado;
}

export { validarAparelhoDoPapel as assertDeviceTypeForRole };
