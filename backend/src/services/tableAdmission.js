import {randomInt} from 'node:crypto';
import {tx} from '../db/pool.js';
import {fail} from '../core/errors.js';
import {parseDbJson} from '../core/dbJson.js';
import {randomToken,sha256,hmac,timingEqual} from '../core/security.js';
import {qrSvg} from '../core/qr.js';

const lifetime=180;
const codeHash=(env,id,code)=>sha256(hmac('table-presence:'+id+':'+code,env.sessionSecret));
async function checkOperation(c){
 const [[op]]=await c.execute("SELECT value_json FROM settings WHERE setting_key='operation'");
 if(!op||parseDbJson(op.value_json).pauseQr!==false)fail('TABLE_QR_PAUSED',409);
}

export async function issueAdmission({number,operator,desk,env}){
 return tx(async c=>{
   await checkOperation(c);
   const [[table]]=await c.execute('SELECT id,number,floor FROM tables WHERE number=? AND active=1 FOR UPDATE',[number]);
   if(!table)fail('TABLE_NOT_FOUND',404);
   if(desk&&desk!==table.floor)fail('WRONG_REGISTER',409);
   const pass=randomToken(),code=String(randomInt(100000,1000000));
   const target=env.appOrigin+'/#visita='+pass;
   const svg=qrSvg(target);
   await c.execute('DELETE FROM table_admissions WHERE table_id=?',[table.id]);
   await c.execute('INSERT INTO table_admissions(table_id,pass_hash,code_hash,issued_by,expires_at) VALUES(?,?,?,?,DATE_ADD(NOW(),INTERVAL ? SECOND))',
     [table.id,sha256(pass),codeHash(env,table.id,code),operator,lifetime]);
   await c.execute("INSERT INTO audit_log(user_id,action,entity_type,entity_id,data_json,created_at) VALUES(?,'TABLE_PASS_ISSUED','TABLE',?,JSON_OBJECT(),NOW())",[operator,String(table.id)]);
   return {tableNumber:table.number,code,qr:'data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64'),expiresIn:lifetime,...(env.nodeEnv==='development'?{target}:{})};
 });
}

export async function beginVisit(body,env){
 const {token,pass,code}=body||{};
 const valid=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{32,128}$/.test(value);
 const byPhone=valid(pass)&&token===undefined;
 const printed=valid(token)&&pass===undefined;
 if(!byPhone&&!printed)fail('TABLE_NOT_FOUND',404);
 const result=await tx(async c=>{
   await checkOperation(c);
   // Always lock the table before its pass, like payment and transfer.
   let table;
   if(pass){
     const [[found]]=await c.execute('SELECT table_id FROM table_admissions WHERE pass_hash=?',[sha256(pass)]);
     if(!found)fail('PRESENCE_INVALID',409);
     [[table]]=await c.execute('SELECT id,number FROM tables WHERE id=? AND active=1 FOR UPDATE',[found.table_id]);
   }else{
     [[table]]=await c.execute('SELECT id,number FROM tables WHERE qr_token_hash=? AND active=1 FOR UPDATE',[sha256(token)]);
   }
   if(!table)fail('TABLE_NOT_FOUND',404);
   if(!pass&&code===undefined)return {tableNumber:table.number,needsPresence:true};
   const [[admission]]=await c.execute('SELECT * FROM table_admissions WHERE table_id=? AND expires_at>NOW() AND attempts<5 FOR UPDATE',[table.id]);
   if(!admission)fail('PRESENCE_INVALID',409);
   if(pass){
     if(!timingEqual(admission.pass_hash,sha256(pass)))fail('PRESENCE_INVALID',409);
   }else if(typeof code!=='string'||!/^\d{6}$/.test(code)||!timingEqual(admission.code_hash,codeHash(env,table.id,code))){
     await c.execute('UPDATE table_admissions SET attempts=attempts+1 WHERE table_id=?',[table.id]);
     return null;
   }
   await c.execute('DELETE FROM table_admissions WHERE table_id=?',[table.id]);
   const session='v2.'+randomToken();
   await c.execute('INSERT INTO table_sessions(table_id,token_hash,expires_at,created_at) VALUES(?,?,DATE_ADD(NOW(),INTERVAL 4 HOUR),NOW())',[table.id,sha256(session)]);
   await c.execute("INSERT INTO audit_log(user_id,action,entity_type,entity_id,data_json,created_at) VALUES(?,'TABLE_PASS_USED','TABLE',?,JSON_OBJECT(),NOW())",[admission.issued_by,String(table.id)]);
   return {tableNumber:table.number,session};
 });
 if(!result)fail('PRESENCE_INVALID',409);
 return result;
}
