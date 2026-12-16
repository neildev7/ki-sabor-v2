import { fail } from './errors.js';
export function toCents(value) {
  if (Number.isInteger(value)) return value;
  if (typeof value === 'string' && /^\d+(?:[.,]\d{1,2})?$/.test(value.trim())) {
    const [i, f=''] = value.replace(',', '.').split('.');
    return Number(i) * 100 + Number((f + '00').slice(0,2));
  }
  fail('INVALID_INPUT', 400);
}
export function assertCents(value, min=0, max=10_000_000) {
  if (!Number.isInteger(value) || value < min || value > max) fail('INVALID_INPUT',400);
  return value;
}
