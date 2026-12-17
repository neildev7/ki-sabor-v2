import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { fail as falhar } from './errors.js';
const scryptAsync = promisify(crypto.scrypt);

function gerarTokenAleatorio(bytes=32) { return crypto.randomBytes(bytes).toString('base64url'); }
export { gerarTokenAleatorio as randomToken };
export function sha256(valor) { return crypto.createHash('sha256').update(String(valor)).digest('hex'); }
export function hmac(valor,segredo){return crypto.createHmac('sha256',String(segredo)).update(String(valor)).digest('base64url');}

function compararEmTempoConstante(a, b) {
  const aa=Buffer.from(String(a)); const bb=Buffer.from(String(b));
  return aa.length===bb.length && crypto.timingSafeEqual(aa,bb);
}

export { compararEmTempoConstante as timingEqual };

async function gerarHashDoPin(pin) {
  validatePin(pin);
  const salt=crypto.randomBytes(16);
  const N=16384,r=8,p=1,keylen=32;
  const chave=await scryptAsync(pin,salt,keylen,{N,r,p,maxmem:64*1024*1024});
  return ['scrypt',N,r,p,salt.toString('base64'),Buffer.from(chave).toString('base64')].join('$');
}

export { gerarHashDoPin as hashPin };

async function verificarPin(pin, encoded) {
  try {
    const [alg,n,r,p,salt64,key64]=String(encoded).split('$');
    if (alg!=='scrypt' || !n || !r || !p || !salt64 || !key64) return false;
    validatePin(pin);
    if(n!=='16384'||r!=='8'||p!=='1'||String(encoded).split('$').length!==6)return false;
    const esperado=Buffer.from(key64,'base64');
    if(esperado.length!==32||Buffer.from(salt64,'base64').length!==16)return false;
    const actual=await scryptAsync(pin,Buffer.from(salt64,'base64'),esperado.length,{N:Number(n),r:Number(r),p:Number(p),maxmem:64*1024*1024});
    return esperado.length===actual.length && crypto.timingSafeEqual(esperado,actual);
  } catch { return false; }
}

export { verificarPin as verifyPin };
export function validatePin(pin) {
  if (!/^\d{6,12}$/.test(String(pin))) falhar('INVALID_PIN',400);
}

function validarNovoPin(pin, ambiente) {
  validatePin(pin);
  if(ambiente.nodeEnv!=='production'||ambiente.deployDomain?.endsWith('.test'))return;
  if(/^(\d{1,3})\1+$/.test(pin)||'01234567890123456789'.includes(pin)||'98765432109876543210'.includes(pin))falhar('WEAK_PIN',400);
}

export { validarNovoPin as validateNewPin };
export function deriveKey(valor) {
  if (!valor) throw new Error('Chave de criptografia ausente');
  const bruto=Buffer.from(valor,'base64');
  if (bruto.length===32) return bruto;
  return crypto.createHash('sha256').update(valor).digest();
}

function cifrarJson(valor, keyInput) {
  const chave=deriveKey(keyInput), iv=crypto.randomBytes(12), cipher=crypto.createCipheriv('aes-256-gcm',chave,iv);
  const plain=Buffer.from(JSON.stringify(valor)); const enc=Buffer.concat([cipher.update(plain),cipher.final()]);
  return `v1.${iv.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}.${enc.toString('base64url')}`;
}

export { cifrarJson as encryptJson };

function decifrarJson(conteudoCifrado, atual, anterior='') {
  const partes=String(conteudoCifrado).split('.'); if (partes.length!==4 || partes[0]!=='v1') throw new Error('Conteúdo cifrado inválido');
  for (const candidate of [atual,anterior].filter(Boolean)) {
    try { const chave=deriveKey(candidate), iv=Buffer.from(partes[1],'base64url'), tag=Buffer.from(partes[2],'base64url'), dados=Buffer.from(partes[3],'base64url');
      if(iv.length!==12||tag.length!==16)throw new Error('Conteúdo cifrado inválido');
      const d=crypto.createDecipheriv('aes-256-gcm',chave,iv,{authTagLength:16}); d.setAuthTag(tag); return JSON.parse(Buffer.concat([d.update(dados),d.final()]).toString('utf8')); } catch {}
  }
  throw new Error('Não foi possível decifrar o conteúdo');
}

export { decifrarJson as decryptJson };
