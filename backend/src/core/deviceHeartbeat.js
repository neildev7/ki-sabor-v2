import { fail } from './errors.js';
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
export function assertDeviceTypeForRole(role,deviceType){
  const expected=DEVICE_BY_ROLE[String(role||'')];
  if(!expected||String(deviceType||'')!==expected)fail('INVALID_INPUT',400);
  return expected;
}
