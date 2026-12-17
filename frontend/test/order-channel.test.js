import {test} from 'node:test';
import assert from 'node:assert/strict';
import {orderContext as contextoDoPedido,chooseChannel as escolherCanal,beginTable as iniciarAtendimentoNaMesa} from '../src/lib/orderChannel.js';

function armazenamento(t){
 const mapa=new Map();
 globalThis.sessionStorage={getItem:k=>mapa.get(k)??null,setItem:(k,v)=>mapa.set(k,v),removeItem:k=>mapa.delete(k)};
 t.after(()=>{delete globalThis.sessionStorage});
 return sessionStorage;
}
test('entrar pelo site não define mesa ou canal automaticamente',t=>{
 armazenamento(t);
 assert.equal(contextoDoPedido().valid,false);
 assert.throws(()=>escolherCanal('COUNTER'));
 escolherCanal('TABLE');
 assert.equal(contextoDoPedido().valid,false);
});
test('modalidades isolam os itens e a chave de envio',t=>{
 armazenamento(t);
 const list=['PICKUP','DINE_IN','DELIVERY'].map(nome=>{escolherCanal(nome);return contextoDoPedido();});
 assert.equal(new Set(list.map(c=>c.cartKey)).size,3);
 assert.equal(new Set(list.map(c=>c.idemKey)).size,3);
 assert.ok(list.every(c=>c.valid&&!c.session&&!c.tableNumber));
});
test('liberar outra mesa limpa a comanda anterior e preserva a retirada',t=>{
 const store=armazenamento(t);
 assert.throws(()=>iniciarAtendimentoNaMesa({session:'local.antiga',tableNumber:1}));
 store.setItem('ks_cart','pendente');store.setItem('ks_order_idem','anterior');
 store.setItem('ks_cart_PICKUP','retirada');
 store.setItem('ks_dine_in_review','identificação cifrada da visita anterior');
 iniciarAtendimentoNaMesa({session:'v2.teste',tableNumber:21});
 assert.equal(contextoDoPedido().tableNumber,'21');
 assert.equal(store.getItem('ks_order_idem'),null);
 assert.equal(store.getItem('ks_cart'),null);
 assert.equal(store.getItem('ks_dine_in_review'),null);
 assert.equal(store.getItem('ks_cart_PICKUP'),'retirada');
 escolherCanal('DELIVERY');
 assert.equal(contextoDoPedido().session,null);
});
