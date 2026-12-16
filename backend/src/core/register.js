import { fail } from './errors.js';

export const REGISTER_CODES=Object.freeze(['LOWER','UPPER','FRONT']);

export function registerOf(req){
  const code=req.headers['x-ks-register'];
  if(!REGISTER_CODES.includes(code))fail('REGISTER_REQUIRED',400);
  return code;
}

export function checkShift(shift,expected){
  if(!shift)fail('CASH_SHIFT_REQUIRED',409);
  if(expected!=null && String(expected)!==String(shift.id))fail('SHIFT_CHANGED',409);
}

export function assertOrderDesk(orders,register){
  if(!orders.length||orders.some(o=>(o.table_id==null?'FRONT':o.floor)!==register))fail('WRONG_REGISTER',409);
}

export function frontDeskOnly(req,res,next){
  if(req.user.role==='CASHIER' && registerOf(req)!=='FRONT')return fail('WRONG_REGISTER',403);
  next();
}

export function canRunStation(role,station){
  return role==='MANAGER'||(role==='CASHIER'?station==='BAR':role===station);
}
