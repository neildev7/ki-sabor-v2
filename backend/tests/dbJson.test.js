import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDbJson } from '../src/core/dbJson.js';

test('MySQL JSON string is parsed', () => {
  assert.deepEqual(parseDbJson('{"pauseQr":true,"retentionDays":90}'), {pauseQr:true,retentionDays:90});
});
test('MySQL JSON object stays an object', () => {
  const cfg={pauseDelivery:false,retentionDays:90};
  assert.strictEqual(parseDbJson(cfg),cfg);
});
test('Empty database row uses fallback', () => {
  assert.deepEqual(parseDbJson(null),{});
  assert.deepEqual(parseDbJson(undefined,{ok:false}),{ok:false});
});
test('Serialized JSON buffer can be read', () => {
  assert.deepEqual(parseDbJson(Buffer.from('{"active":true}')),{active:true});
});
