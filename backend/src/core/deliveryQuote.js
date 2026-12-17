import crypto from 'node:crypto';
import { hmac, timingEqual as compararEmTempoConstante } from './security.js';
import { fail as falhar } from './errors.js';

export function signDeliveryQuoteToken({ quoteId: cotacaoId, nonce, secret: segredo }) {
  const corpo = `${cotacaoId}.${nonce}`;
  return `${corpo}.${hmac(corpo, segredo)}`;
}

export function verifyDeliveryQuoteToken(token, segredo) {
  const partes = String(token || '').split('.');
  if (partes.length !== 3) falhar('INVALID_QUOTE', 409);
  const [cotacaoId, nonce, signature] = partes;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(cotacaoId)) falhar('INVALID_QUOTE', 409);
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(nonce)) falhar('INVALID_QUOTE', 409);
  const corpo = `${cotacaoId}.${nonce}`;
  const esperado = hmac(corpo, segredo);
  if (!compararEmTempoConstante(signature, esperado)) falhar('INVALID_QUOTE', 409);
  return { quoteId: cotacaoId, nonce };
}

export function tableDeliveryChannel(canal) {
  return canal === 'TABLE' || canal === 'ASSISTED';
}
