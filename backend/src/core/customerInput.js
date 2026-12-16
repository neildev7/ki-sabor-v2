import { fail } from './errors.js';
import { asObject } from './input.js';

export function normalizePhone(value) {
  const phone = String(value || '').replace(/\D/g, '');
  if (!/^\d{10,13}$/.test(phone)) fail('INVALID_INPUT', 400);
  return phone;
}
export function customerInput(body) {
  const b = asObject(body), name = String(b.name || '').trim(), phone = normalizePhone(b.phone);
  const notes = String(b.notes || '').trim();
  if (!name || name.length > 120 || notes.length > 500) fail('INVALID_INPUT', 400);
  const raw = asObject(b.address);
  const address = Object.fromEntries(['street', 'number', 'complement', 'neighborhood', 'city', 'zip'].map(k => [k, String(raw[k] || '').trim()]));
  if (Object.values(address).some(x => x.length > 160) || (address.zip && !/^\d{8}$/.test(address.zip.replace(/\D/g, '')))) fail('INVALID_INPUT', 400);
  address.zip = address.zip.replace(/\D/g, '');
  return { name, phone, profile: { notes, address } };
}
