import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDbJson as interpretarJsonDoBanco } from '../src/core/dbJson.js';

test('MySQL JSON string is parsed', () => {
  assert.deepEqual(interpretarJsonDoBanco('{"pauseQr":true,"retentionDays":90}'), {pauseQr:true,retentionDays:90});
});
test('MySQL JSON object stays an object', () => {
  const cfg={pauseDelivery:false,retentionDays:90};
  assert.strictEqual(interpretarJsonDoBanco(cfg),cfg);
});
test('Empty database row uses fallback', () => {
  assert.deepEqual(interpretarJsonDoBanco(null),{});
  assert.deepEqual(interpretarJsonDoBanco(undefined,{ok:false}),{ok:false});
});
test('Serialized JSON buffer can be read', () => {
  assert.deepEqual(interpretarJsonDoBanco(Buffer.from('{"active":true}')),{active:true});
});
