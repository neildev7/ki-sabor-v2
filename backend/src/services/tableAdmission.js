import {randomInt} from 'node:crypto';
import {tx as transacao} from '../db/pool.js';
import {fail as falhar} from '../core/errors.js';
import {parseDbJson as interpretarJsonDoBanco} from '../core/dbJson.js';
import {randomToken as gerarTokenAleatorio,sha256,hmac,timingEqual as compararEmTempoConstante} from '../core/security.js';
import {qrSvg} from '../core/qr.js';

const lifetime=180;
const hashDoCodigo=(ambiente,id,codigo)=>sha256(hmac('table-presence:'+id+':'+codigo,ambiente.sessionSecret));
async function checkOperation(c){
 const [[operacao]]=await c.execute("SELECT value_json FROM settings WHERE setting_key='operation'");
 if(!operacao||interpretarJsonDoBanco(operacao.value_json).pauseQr!==false)falhar('TABLE_QR_PAUSED',409);
}

async function emitirLiberacao({number: numero,operator: operador,desk: posto,env: ambiente,origin: origemRequisicao}) {
 return transacao(async c=>{
   await checkOperation(c);
   const [[mesa]]=await c.execute('SELECT id,number,floor FROM tables WHERE number=? AND active=1 FOR UPDATE',[numero]);
   if(!mesa)falhar('TABLE_NOT_FOUND',404);
   if(posto&&posto!==mesa.floor)falhar('WRONG_REGISTER',409);
   const pass=gerarTokenAleatorio(),codigo=String(randomInt(100000,1000000));
   const origemBase=origemRequisicao||ambiente.appOrigin.split(',')[0].trim()||'http://localhost:5173';
   const alvo=origemBase+'/#visita='+pass;
   const svg=qrSvg(alvo);
   await c.execute('DELETE FROM table_admissions WHERE table_id=?',[mesa.id]);
   await c.execute('INSERT INTO table_admissions(table_id,pass_hash,code_hash,issued_by,expires_at) VALUES(?,?,?,?,DATE_ADD(NOW(),INTERVAL ? SECOND))',
     [mesa.id,sha256(pass),hashDoCodigo(ambiente,mesa.id,codigo),operador,lifetime]);
   await c.execute("INSERT INTO audit_log(user_id,action,entity_type,entity_id,data_json,created_at) VALUES(?,'TABLE_PASS_ISSUED','TABLE',?,JSON_OBJECT(),NOW())",[operador,String(mesa.id)]);
   return {tableNumber:mesa.number,code: codigo,qr:'data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64'),expiresIn:lifetime,...(ambiente.nodeEnv==='development'?{target: alvo}:{})};
 });
}

export { emitirLiberacao as issueAdmission };

async function iniciarVisita(corpo, ambiente) {
 const {token,pass,code: codigo}=corpo||{};
 const valido=valor=>typeof valor==='string'&&/^[a-zA-Z0-9_-]{32,128}$/.test(valor);
 const byPhone=valido(pass)&&token===undefined;
 const printed=valido(token)&&pass===undefined;
 if(!byPhone&&!printed)falhar('TABLE_NOT_FOUND',404);
 const resultado=await transacao(async c=>{
   await checkOperation(c);
   // Bloqueie a mesa antes da liberação, como no pagamento e na transferência.
   let mesa;
   if(pass){
     const [[found]]=await c.execute('SELECT table_id FROM table_admissions WHERE pass_hash=?',[sha256(pass)]);
     if(!found)falhar('PRESENCE_INVALID',409);
     [[mesa]]=await c.execute('SELECT id,number FROM tables WHERE id=? AND active=1 FOR UPDATE',[found.table_id]);
   }else{
     [[mesa]]=await c.execute('SELECT id,number FROM tables WHERE qr_token_hash=? AND active=1 FOR UPDATE',[sha256(token)]);
   }
   if(!mesa)falhar('TABLE_NOT_FOUND',404);
   if(!pass&&codigo===undefined){
     const sessao='v2.'+gerarTokenAleatorio();
     await c.execute('INSERT INTO table_sessions(table_id,token_hash,expires_at,created_at) VALUES(?,?,DATE_ADD(NOW(),INTERVAL 4 HOUR),NOW())',[mesa.id,sha256(sessao)]);
     await c.execute("INSERT INTO audit_log(user_id,action,entity_type,entity_id,data_json,created_at) VALUES(?,'TABLE_PASS_USED','TABLE',?,JSON_OBJECT(),NOW())",[null,String(mesa.id)]);
     return {tableNumber:mesa.number,session: sessao};
   }
   const [[admission]]=await c.execute('SELECT * FROM table_admissions WHERE table_id=? AND expires_at>NOW() AND attempts<5 FOR UPDATE',[mesa.id]);
   if(!admission)falhar('PRESENCE_INVALID',409);
   if(pass){
     if(!compararEmTempoConstante(admission.pass_hash,sha256(pass)))falhar('PRESENCE_INVALID',409);
   }else if(typeof codigo!=='string'||!/^\d{6}$/.test(codigo)||!compararEmTempoConstante(admission.code_hash,hashDoCodigo(ambiente,mesa.id,codigo))){
     await c.execute('UPDATE table_admissions SET attempts=attempts+1 WHERE table_id=?',[mesa.id]);
     return null;
   }
   await c.execute('DELETE FROM table_admissions WHERE table_id=?',[mesa.id]);
   const sessao='v2.'+gerarTokenAleatorio();
   await c.execute('INSERT INTO table_sessions(table_id,token_hash,expires_at,created_at) VALUES(?,?,DATE_ADD(NOW(),INTERVAL 4 HOUR),NOW())',[mesa.id,sha256(sessao)]);
   await c.execute("INSERT INTO audit_log(user_id,action,entity_type,entity_id,data_json,created_at) VALUES(?,'TABLE_PASS_USED','TABLE',?,JSON_OBJECT(),NOW())",[admission.issued_by,String(mesa.id)]);
   return {tableNumber:mesa.number,session: sessao};
 });
 if(!resultado)falhar('PRESENCE_INVALID',409);
 return resultado;
}

export { iniciarVisita as beginVisit };
