import test from 'node:test';
import assert from 'node:assert/strict';
import {customerInput as dadosDoCliente,normalizePhone as normalizarTelefone} from '../src/core/customerInput.js';

test('telefone do cliente é normalizado para histórico e evita formatação duplicada',()=>{
  assert.equal(normalizarTelefone('(12) 99999-1234'),'12999991234');
  const x=dadosDoCliente({name:' Cliente ',phone:'(12) 99999-1234',notes:'Sem cebola',address:{zip:'12600-000'}});
  assert.equal(x.name,'Cliente'); assert.equal(x.phone,'12999991234');assert.equal(x.profile.address.zip,'12600000');
});
test('cadastro rejeita telefone ruim e excesso de informação pessoal',()=>{
  assert.throws(()=>dadosDoCliente({name:'A',phone:'555'}));
  assert.throws(()=>dadosDoCliente({name:'A',phone:'12999991234',notes:'x'.repeat(501)}));
  assert.throws(()=>dadosDoCliente({name:'A',phone:'12999991234',address:{zip:'123'}}));
});
