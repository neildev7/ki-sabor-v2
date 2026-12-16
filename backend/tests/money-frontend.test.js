import test from 'node:test';import assert from 'node:assert/strict';import {parseMoneyToCents} from '../../frontend/src/lib/money.js';
for(const [input,expected] of [['12,34',1234],['12.34',1234],['1.234,56',123456],['1,234.56',123456],['1234',123400]])test(`parser monetário ${input}`,()=>assert.equal(parseMoneyToCents(input),expected));
test('parser monetário recusa lixo',()=>assert.ok(Number.isNaN(parseMoneyToCents('12a34'))));
