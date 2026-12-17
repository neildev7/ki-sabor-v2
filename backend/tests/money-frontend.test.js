import test from 'node:test';import assert from 'node:assert/strict';import {parseMoneyToCents as converterReaisEmCentavos} from '../../frontend/src/lib/money.js';
for(const [input,esperado] of [['12,34',1234],['12.34',1234],['1.234,56',123456],['1,234.56',123456],['1234',123400]])test(`parser monetário ${input}`,()=>assert.equal(converterReaisEmCentavos(input),esperado));
test('parser monetário recusa lixo',()=>assert.ok(Number.isNaN(converterReaisEmCentavos('12a34'))));
