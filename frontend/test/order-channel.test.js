import {test} from 'node:test';
import assert from 'node:assert/strict';
import {orderContext,chooseChannel,beginTable} from '../src/lib/orderChannel.js';

function storage(t){
 const map=new Map();
 globalThis.sessionStorage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 t.after(()=>{delete globalThis.sessionStorage});
 return sessionStorage;
}
test('entrar pelo site não define mesa ou canal automaticamente',t=>{
 storage(t);
 assert.equal(orderContext().valid,false);
 assert.throws(()=>chooseChannel('COUNTER'));
 chooseChannel('TABLE');
 assert.equal(orderContext().valid,false);
});
test('modalidades isolam os itens e a chave de envio',t=>{
 storage(t);
 const list=['PICKUP','DINE_IN','DELIVERY'].map(name=>{chooseChannel(name);return orderContext()});
 assert.equal(new Set(list.map(c=>c.cartKey)).size,3);
 assert.equal(new Set(list.map(c=>c.idemKey)).size,3);
 assert.ok(list.every(c=>c.valid&&!c.session&&!c.tableNumber));
});
test('liberar outra mesa limpa a comanda anterior e preserva a retirada',t=>{
 const store=storage(t);
 assert.throws(()=>beginTable({session:'local.antiga',tableNumber:1}));
 store.setItem('ks_cart','pendente');store.setItem('ks_order_idem','anterior');
 store.setItem('ks_cart_PICKUP','retirada');
 beginTable({session:'v2.teste',tableNumber:21});
 assert.equal(orderContext().tableNumber,'21');
 assert.equal(store.getItem('ks_order_idem'),null);
 assert.equal(store.getItem('ks_cart'),null);
 assert.equal(store.getItem('ks_cart_PICKUP'),'retirada');
 chooseChannel('DELIVERY');
 assert.equal(orderContext().session,null);
});
