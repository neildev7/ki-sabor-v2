import assert from 'node:assert/strict';
import {test} from 'node:test';
import {
 lerIdentificacaoParaMesa,
 prepararIdentificacaoParaMesa,
 protegerCpfNaIdempotencia,
 validarIdentificacaoDoPedido,
} from '../src/core/identificacaoPedido.js';

const contato={customerName:'  Pessoa de teste  ',customerPhone:'+55 (12) 90000-0000',customerCpf:'529.982.247-25'};
const identificacao={nome:'Pessoa de teste',telefone:'12900000000',cpf:'52998224725'};

test('valida o nome, o telefone com DDD e os dígitos do CPF',()=>{
 assert.deepEqual(validarIdentificacaoDoPedido(contato),identificacao);
 assert.equal(validarIdentificacaoDoPedido({...contato,customerPhone:'(12) 3000-0000'}).telefone,'1230000000');
 assert.throws(()=>validarIdentificacaoDoPedido({...contato,customerName:'  '}),{code:'INVALID_CUSTOMER_NAME'});
 assert.throws(()=>validarIdentificacaoDoPedido({...contato,customerPhone:'90000-0000'}),{code:'INVALID_CUSTOMER_PHONE'});
 for(const customerCpf of [undefined,'11111111111','529.982.247-26','052998224725']){
   assert.throws(()=>validarIdentificacaoDoPedido({...contato,customerCpf}),{code:'INVALID_CUSTOMER_CPF'});
 }
});

test('identificação cifrada da seleção expira e aceita a chave anterior durante a troca de chaves',()=>{
 const chave='teste de chave';
 const agora=1234;
 const token=prepararIdentificacaoParaMesa(contato,chave,agora);
 assert.ok(!token.includes(identificacao.cpf));
 assert.deepEqual(lerIdentificacaoParaMesa(token,'chave nova',chave,agora+1),identificacao);
 assert.throws(()=>lerIdentificacaoParaMesa(token,chave,'',agora+30*60_000),{code:'DINE_CONTACT_EXPIRED'});
 const partes=token.split('.');
 partes[3]=(partes[3][0]==='A'?'B':'A')+partes[3].slice(1);
 assert.throws(()=>lerIdentificacaoParaMesa(partes.join('.'),chave,'',agora),{code:'DINE_CONTACT_EXPIRED'});
});

test('usa um código protegido por chave para comparar reenvios do mesmo CPF',()=>{
 const protegido=protegerCpfNaIdempotencia(contato,'segredo de teste');
 assert.notEqual(protegido.customerCpf,contato.customerCpf);
 assert.deepEqual(protegido,protegerCpfNaIdempotencia(contato,'segredo de teste'));
 assert.notEqual(protegido.customerCpf,protegerCpfNaIdempotencia(contato,'outro segredo').customerCpf);
 assert.deepEqual(protegerCpfNaIdempotencia({items:[]},'segredo de teste'),{items:[]});
});
