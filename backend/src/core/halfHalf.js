import { fail } from './errors.js';

export function assertHalfHalfEnabled(flavors){
  if(!Array.isArray(flavors)||flavors.length<2)return;
  if(flavors.some(f=>!Number(f.half_half_enabled)))fail('HALF_HALF_INCOMPATIBLE',409);
}
