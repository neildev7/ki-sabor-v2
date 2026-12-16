import { fail } from './errors.js';

export function asObject(value){
  return value&&typeof value==='object'&&!Array.isArray(value)?value:{};
}

export function positiveInteger(value){
  const n=Number(value);
  if(!Number.isInteger(n)||n<=0)fail('INVALID_INPUT',400);
  return n;
}

export function oneOf(value,allowed){
  if(!Array.isArray(allowed)||!allowed.includes(value))fail('INVALID_INPUT',400);
  return value;
}
