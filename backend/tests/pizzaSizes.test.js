import test from 'node:test';
import assert from 'node:assert/strict';
import {computePizzaPrice as calcularPrecoDaPizza} from '../src/core/pricing.js';
import {availableSizes as tamanhosDisponiveis,distributeSlices as distribuirFatias,priceForFlavors as precoDosSabores} from '../../frontend/src/lib/pizzaSizes.js';

const tamanhos=[['G',8,0],['M',6,500],['B',4,1000]].map(([codigo,slices_count,discount_cents])=>({code: codigo,slices_count,discount_cents,extra_cents:0}));
const pizza={id:1,price_cents:4800,station:'PIZZAIOLO'};
const second={...pizza,id:2,price_cents:6200};

for(const [index,tamanho] of tamanhos.entries()){
 test('Tamanho '+tamanho.code+' mantém preço e fatias entre o cardápio e o caixa',()=>{
  for(const n of [1,2,3,4]){
    const portions=distribuirFatias(tamanho.slices_count,n);
    assert.equal(portions.length,n);
    assert.ok(portions.every(v=>v>=1));
    assert.equal(portions.reduce((a,b)=>a+b),tamanho.slices_count);
  }
  assert.equal(precoDosSabores([pizza],tamanho),[4800,4300,3800][index]);
  for(const sabores of [[pizza],[pizza,second],[second,pizza]]){
   const unidade=precoDosSabores(sabores,tamanho,[],{price_cents:1200});
   const resultado=calcularPrecoDaPizza({
     flavors:sabores.map(f=>({id:f.id,kind:'SAVORY',basePriceCents:f.price_cents})),
     sizeCode:tamanho.code,sizesByFlavor:{global:{[tamanho.code]:{available:true,extraCents:0}}},
     discountCents:tamanho.discount_cents,crustCents:1200,quantity:2
   });
   assert.equal(unidade,(sabores.length===1?4800:6200)-tamanho.discount_cents+1200);
   assert.deepEqual(resultado,{unitCents:unidade,totalCents:2*unidade});
  }
 });
}
test('Tamanhos menores são exclusivos de pizza e respeitam a disponibilidade dos dois sabores',()=>{
 for(const estacao of ['CASHIER','KITCHEN']){
  const other={...pizza,station: estacao,price_cents:600};
  assert.deepEqual(tamanhosDisponiveis({sizes: tamanhos},[other]),[tamanhos[0]]);
  assert.equal(precoDosSabores([other],tamanhos[2]),600);
 }
 const menu={sizes: tamanhos,overrides:[{product_id:2,size_code:'M',available:0}]};
 assert.deepEqual(tamanhosDisponiveis(menu,[pizza,second]).map(s=>s.code),['G','B']);
 assert.deepEqual(tamanhosDisponiveis(menu,[pizza]).map(s=>s.code),['G','M','B']);
});
test('Desconto inválido não pode zerar ou tornar negativo o preço da pizza',()=>{
 for (const descontoEmCentavos of [1000,1001,-1])assert.throws(()=>calcularPrecoDaPizza({
  flavors:[{id:1,kind:'SAVORY',basePriceCents:1000}],sizeCode:'B',
  sizesByFlavor:{global:{B:{available:true}}},discountCents: descontoEmCentavos,crustCents:1200
 }));
});
