import test from 'node:test';
import assert from 'node:assert/strict';
import {membersAtAnchor} from '../src/services/tableMembers.js';

// Simulated persistence for two clients sharing a table visit.
function memoryStore(){
 const visits=[],members=[],orders=[];
 return {orders,async execute(sql,args){
  if(sql.startsWith('SELECT id FROM table_visits')){
   const visit=visits.find(v=>v.table===args[0]);
   return [[...(visit?[{id:visit.id}]:[])],[]];
  }
  if(sql.startsWith('INSERT INTO table_visits')){
   const id=visits.length+1;visits.push({id,table:args[0]});return [{insertId:id},[]];
  }
  if(sql.startsWith('INSERT INTO table_members')){
   const id=members.length+1;members.push({id,visit:args[0],name:args[1]});return [{insertId:id},[]];
  }
  if(sql.includes('FROM table_members m LEFT JOIN orders')){
   return [members.filter(m=>m.visit===args[0]).map(m=>({...m,total:orders
    .filter(o=>o.member===m.id&&!['CANCELLED','FINALIZED'].includes(o.status))
    .reduce((sum,o)=>sum+o.cents,0)})),[]];
  }
  throw Error('Consulta inesperada: '+sql);
 }};
}

test('dois clientes veem pessoas homônimas distintas e seus subtotais',async()=>{
 const db=memoryStore();
 assert.deepEqual(await membersAtAnchor(db,20),{members:[]});
 const first=await membersAtAnchor(db,20,'Ana');
 const second=await membersAtAnchor(db,20,'Ana');
 assert.notEqual(first.members[0].id,second.members[1].id);
 db.orders.push({member:1,cents:4800,status:'CONFIRMED'},
  {member:2,cents:6000,status:'DELIVERED'},{member:1,cents:1000,status:'CANCELLED'});
 const clientA=await membersAtAnchor(db,20),clientB=await membersAtAnchor(db,20);
 assert.deepEqual(clientA,clientB);
 assert.deepEqual(clientA.members,[{id:1,name:'Ana',totalCents:4800},{id:2,name:'Ana',totalCents:6000}]);
 assert.deepEqual(await membersAtAnchor(db,21),{members:[]});
});
