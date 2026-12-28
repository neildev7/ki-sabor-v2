import test from 'node:test';
import assert from 'node:assert/strict';
import {quantityMilli,sumUsage} from '../src/services/ingredientStock.js';

test('quantidades usam milésimos da unidade base',()=>{
 assert.equal(quantityMilli('1,125'),1125);
 assert.equal(quantityMilli('0',{zero:true}),0);
 assert.throws(()=>quantityMilli('0'));
 assert.throws(()=>quantityMilli('0,0001'));
});

test('consumo proporcional aos sabores é arredondado após a soma',()=>{
 assert.deepEqual(sumUsage([
  {ingredient_id:1,quantity_milli:1000,quantity:2,slice_count:3,total_slices:8},
  {ingredient_id:1,quantity_milli:2000,quantity:2,slice_count:5,total_slices:8}
 ]),[{ingredientId:1,quantityMilli:3250}]);
 assert.deepEqual(sumUsage([
  {ingredient_id:2,quantity_milli:1,quantity:1,slice_count:1,total_slices:3},
  {ingredient_id:2,quantity_milli:1,quantity:1,slice_count:1,total_slices:3}
 ]),[{ingredientId:2,quantityMilli:1}]);
});
