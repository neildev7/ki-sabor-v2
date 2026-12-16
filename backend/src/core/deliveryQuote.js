import crypto from 'node:crypto';
import { hmac, timingEqual } from './security.js';
import { fail } from './errors.js';

export function signDeliveryQuoteToken({ quoteId, nonce, secret }) {
  const body = `${quoteId}.${nonce}`;
  return `${body}.${hmac(body, secret)}`;
}

export function verifyDeliveryQuoteToken(token, secret) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) fail('INVALID_QUOTE', 409);
  const [quoteId, nonce, signature] = parts;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(quoteId)) fail('INVALID_QUOTE', 409);
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(nonce)) fail('INVALID_QUOTE', 409);
  const body = `${quoteId}.${nonce}`;
  const expected = hmac(body, secret);
  if (!timingEqual(signature, expected)) fail('INVALID_QUOTE', 409);
  return { quoteId, nonce };
}

export function tableDeliveryChannel(channel) {
  return channel === 'TABLE' || channel === 'ASSISTED';
}
