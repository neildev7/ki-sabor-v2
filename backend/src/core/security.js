import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { fail } from './errors.js';
const scryptAsync = promisify(crypto.scrypt);

export function randomToken(bytes=32) { return crypto.randomBytes(bytes).toString('base64url'); }
export function sha256(value) { return crypto.createHash('sha256').update(String(value)).digest('hex'); }
export function hmac(value,secret){return crypto.createHmac('sha256',String(secret)).update(String(value)).digest('base64url');}
export function timingEqual(a,b) {
  const aa=Buffer.from(String(a)); const bb=Buffer.from(String(b));
  return aa.length===bb.length && crypto.timingSafeEqual(aa,bb);
}
export async function hashPin(pin) {
  validatePin(pin);
  const salt=crypto.randomBytes(16);
  const N=16384,r=8,p=1,keylen=32;
  const key=await scryptAsync(pin,salt,keylen,{N,r,p,maxmem:64*1024*1024});
  return ['scrypt',N,r,p,salt.toString('base64'),Buffer.from(key).toString('base64')].join('$');
}
export async function verifyPin(pin, encoded) {
  try {
    const [alg,n,r,p,salt64,key64]=String(encoded).split('$');
    if (alg!=='scrypt' || !n || !r || !p || !salt64 || !key64) return false;
    validatePin(pin);
    if(n!=='16384'||r!=='8'||p!=='1'||String(encoded).split('$').length!==6)return false;
    const expected=Buffer.from(key64,'base64');
    if(expected.length!==32||Buffer.from(salt64,'base64').length!==16)return false;
    const actual=await scryptAsync(pin,Buffer.from(salt64,'base64'),expected.length,{N:Number(n),r:Number(r),p:Number(p),maxmem:64*1024*1024});
    return expected.length===actual.length && crypto.timingSafeEqual(expected,actual);
  } catch { return false; }
}
export function validatePin(pin) {
  if (!/^\d{6,12}$/.test(String(pin))) fail('INVALID_PIN',400);
}
export function validateNewPin(pin,env) {
  validatePin(pin);
  if(env.nodeEnv!=='production'||env.deployDomain?.endsWith('.test'))return;
  if(/^(\d{1,3})\1+$/.test(pin)||'01234567890123456789'.includes(pin)||'98765432109876543210'.includes(pin))fail('WEAK_PIN',400);
}
export function deriveKey(value) {
  if (!value) throw new Error('Missing encryption key');
  const raw=Buffer.from(value,'base64');
  if (raw.length===32) return raw;
  return crypto.createHash('sha256').update(value).digest();
}
export function encryptJson(value,keyInput) {
  const key=deriveKey(keyInput), iv=crypto.randomBytes(12), cipher=crypto.createCipheriv('aes-256-gcm',key,iv);
  const plain=Buffer.from(JSON.stringify(value)); const enc=Buffer.concat([cipher.update(plain),cipher.final()]);
  return `v1.${iv.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}.${enc.toString('base64url')}`;
}
export function decryptJson(payload,current,previous='') {
  const parts=String(payload).split('.'); if (parts.length!==4 || parts[0]!=='v1') throw new Error('Invalid ciphertext');
  for (const candidate of [current,previous].filter(Boolean)) {
    try { const key=deriveKey(candidate), iv=Buffer.from(parts[1],'base64url'), tag=Buffer.from(parts[2],'base64url'), data=Buffer.from(parts[3],'base64url');
      if(iv.length!==12||tag.length!==16)throw new Error('Invalid ciphertext');
      const d=crypto.createDecipheriv('aes-256-gcm',key,iv,{authTagLength:16}); d.setAuthTag(tag); return JSON.parse(Buffer.concat([d.update(data),d.final()]).toString('utf8')); } catch {}
  }
  throw new Error('Unable to decrypt');
}
