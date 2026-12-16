/**
 * mysql2 can return MySQL JSON columns either as parsed JavaScript values
 * or as serialized JSON strings, depending on the connection configuration.
 */
export function parseDbJson(value, fallback = {}) {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'string' || Buffer.isBuffer(value)) return JSON.parse(String(value));
  return value;
}
