import test from 'node:test';
import assert from 'node:assert/strict';
import {computePizzaPrice} from '../src/core/pricing.js';
import {availableSizes,distributeSlices,priceForFlavors} from '../../frontend/src/lib/pizzaSizes.js';

const sizes=[['G',8,0],['M',6,500],['B',4,1000]].map(([code,slices_count,discount_cents])=>({code,slices_count,discount_cents,extra_cents:0}));
const pizza={id:1,price_cents:4800,station:'PIZZAIOLO'};
const second={...pizza,id:2,price_cents:6200};

for(const [index,size] of sizes.entries()){
 test('Tamanho '+size.code+' mantém preço e fatias entre o cardápio e o caixa',()=>{
  for(const n of [1,2,3,4]){
    const portions=distributeSlices(size.slices_count,n);
    assert.equal(portions.length,n);
    assert.ok(portions.every(v=>v>=1));
    assert.equal(portions.reduce((a,b)=>a+b),size.slices_count);
  }
  assert.equal(priceForFlavors([pizza],size),[4800,4300,3800][index]);
  for(const flavors of [[pizza],[pizza,second],[second,pizza]]){
   const unit=priceForFlavors(flavors,size,[],{price_cents:1200});
   const result=computePizzaPrice({
     flavors:flavors.map(f=>({id:f.id,kind:'SAVORY',basePriceCents:f.price_cents})),
     sizeCode:size.code,sizesByFlavor:{global:{[size.code]:{available:true,extraCents:0}}},
     discountCents:size.discount_cents,crustCents:1200,quantity:2
   });
   assert.equal(unit,(flavors.length===1?4800:6200)-size.discount_cents+1200);
   assert.deepEqual(result,{unitCents:unit,totalCents:2*unit});
  }
 });
}
test('Tamanhos menores são exclusivos de pizza e respeitam a disponibilidade dos dois sabores',()=>{
 for(const station of ['BAR','KITCHEN']){
  const other={...pizza,station,price_cents:600};
  assert.deepEqual(availableSizes({sizes},[other]),[sizes[0]]);
  assert.equal(priceForFlavors([other],sizes[2]),600);
 }
 const menu={sizes,overrides:[{product_id:2,size_code:'M',available:0}]};
 assert.deepEqual(availableSizes(menu,[pizza,second]).map(s=>s.code),['G','B']);
 assert.deepEqual(availableSizes(menu,[pizza]).map(s=>s.code),['G','M','B']);
});
test('Desconto inválido não pode zerar ou tornar negativo o preço da pizza',()=>{
 for (const discountCents of [1000,1001,-1])assert.throws(()=>computePizzaPrice({
  flavors:[{id:1,kind:'SAVORY',basePriceCents:1000}],sizeCode:'B',
  sizesByFlavor:{global:{B:{available:true}}},discountCents,crustCents:1200
 }));
});
