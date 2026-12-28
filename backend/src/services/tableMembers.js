import {tx} from '../db/pool.js';
import {sha256} from '../core/security.js';
import {fail} from '../core/errors.js';

// Linked tables share the visit anchored to the lowest table id.
export async function visitAnchor(c,tableId){
 const [[table]]=await c.execute('SELECT id,group_id FROM tables WHERE id=? AND active=1 FOR UPDATE',[tableId]);
 if(!table)fail('TABLE_NOT_FOUND',404);
 if(!table.group_id)return table.id;
 const [tables]=await c.execute('SELECT id FROM tables WHERE group_id=? AND active=1 ORDER BY id FOR UPDATE',[table.group_id]);
 return tables[0].id;
}

async function sessionAnchor(c,session){
 if(!session)fail('TABLE_NOT_FOUND',404);
 const [[table]]=await c.execute('SELECT t.id FROM table_sessions s JOIN tables t ON t.id=s.table_id WHERE s.token_hash=? AND s.expires_at>NOW() AND t.active=1',[sha256(session)]);
 if(!table)fail('TABLE_NOT_FOUND',404);
 return visitAnchor(c,table.id);
}

export async function tableMembers(session,name){
 if(name!==undefined){name=typeof name==='string'?name.trim():'';if(name.length<2||name.length>60||/[\p{Cc}]/u.test(name))fail('INVALID_INPUT',400);}
 return tx(async c=>{
  const anchor=await sessionAnchor(c,session);
  return membersAtAnchor(c,anchor,name);
 });
}

export async function membersAtAnchor(c,anchor,name){
  let [[visit]]=await c.execute('SELECT id FROM table_visits WHERE table_id=? AND closed_at IS NULL ORDER BY id DESC LIMIT 1',[anchor]);
  if(name!==undefined){
   if(!visit){const [r]=await c.execute('INSERT INTO table_visits(table_id) VALUES(?)',[anchor]);visit={id:r.insertId};}
   await c.execute('INSERT INTO table_members(visit_id,name) VALUES(?,?)',[visit.id,name]);
  }
  if(!visit)return {members:[]};
  const [members]=await c.execute(`SELECT m.id,m.name,COALESCE(SUM(CASE WHEN o.status NOT IN ('CANCELLED','FINALIZED') THEN o.total_cents ELSE 0 END),0) total
   FROM table_members m LEFT JOIN orders o ON o.table_member_id=m.id WHERE m.visit_id=? GROUP BY m.id,m.name ORDER BY m.id`,[visit.id]);
  return {members:members.map(m=>({id:Number(m.id),name:m.name,totalCents:Number(m.total)}))};
}

export async function memberForOrder(c,tableId,memberId){
 if(!Number.isSafeInteger(Number(memberId))||Number(memberId)<1)fail('INVALID_INPUT',400);
 const anchor=await visitAnchor(c,tableId);
 const [[member]]=await c.execute(`SELECT m.id,m.name FROM table_members m JOIN table_visits v ON v.id=m.visit_id WHERE m.id=? AND v.table_id=? AND v.closed_at IS NULL`,[memberId,anchor]);
 if(!member)fail('INVALID_INPUT',409);
 return member;
}

// Preserve participant IDs when tables are joined or an account is moved.
export async function mergeTableVisits(c,tableIds,anchor){
 const [visits]=await c.query('SELECT id,table_id FROM table_visits WHERE table_id IN (?) AND closed_at IS NULL ORDER BY id FOR UPDATE',[tableIds]);
 if(!visits.length)return;
 const keeper=visits.find(v=>Number(v.table_id)===Number(anchor))||visits[0];
 for(const visit of visits){
  if(visit.id===keeper.id)continue;
  await c.execute('UPDATE table_members SET visit_id=? WHERE visit_id=?',[keeper.id,visit.id]);
  await c.execute('UPDATE table_visits SET closed_at=NOW() WHERE id=?',[visit.id]);
 }
 await c.execute('UPDATE table_visits SET table_id=? WHERE id=?',[anchor,keeper.id]);
}

// A detached table receives its own participants for its open orders.
export async function splitTableVisit(c,detachedId,remainingIds){
 if(!remainingIds.length)return;
 const all=[detachedId,...remainingIds];
 const [visits]=await c.query('SELECT id FROM table_visits WHERE table_id IN (?) AND closed_at IS NULL ORDER BY id FOR UPDATE',[all]);
 if(!visits.length)return;
 await mergeTableVisits(c,all,Math.min(...remainingIds.map(Number)));
 const [members]=await c.execute(`SELECT DISTINCT m.id,m.name FROM table_members m JOIN orders o ON o.table_member_id=m.id
  WHERE o.table_id=? AND o.status NOT IN ('FINALIZED','CANCELLED')`,[detachedId]);
 if(!members.length)return;
 const [created]=await c.execute('INSERT INTO table_visits(table_id) VALUES(?)',[detachedId]);
 for(const member of members){
  const [copy]=await c.execute('INSERT INTO table_members(visit_id,name) VALUES(?,?)',[created.insertId,member.name]);
  await c.execute("UPDATE orders SET table_member_id=? WHERE table_id=? AND table_member_id=? AND status NOT IN ('FINALIZED','CANCELLED')",[copy.insertId,detachedId,member.id]);
 }
}
