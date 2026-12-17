import 'dotenv/config';
import { pool,tx } from '../src/db/pool.js';
import { loadEnv } from '../src/config/env.js';
import { decryptJson,encryptJson } from '../src/core/security.js';
const env=loadEnv();if(!env.previousDataKey)throw new Error('DATA_ENCRYPTION_KEY_PREVIOUS não configurada.');
function needsRotation(payload){if(!payload)return null;try{decryptJson(payload,env.dataKey,'');return null}catch{}return decryptJson(payload,env.previousDataKey,'')}
let rotated=0;
async function rotateTable({select,fields,update,idField='id'}){
  let offset=0;
  for(;;){const [rows]=await pool.query(`${select} LIMIT 250 OFFSET ${offset}`);if(!rows.length)break;
    for(const row of rows){const changes={};for(const field of fields){const plain=needsRotation(row[field]);if(plain!==null)changes[field]=encryptJson(plain,env.dataKey)}if(Object.keys(changes).length){await tx(async c=>{const sets=Object.keys(changes).map(k=>`${k}=?`).join(',');await c.execute(`UPDATE ${row.__table} SET ${sets} WHERE ${idField}=?`,[...Object.values(changes),row[idField]])});rotated++;}}
    offset+=rows.length;
  }
}
try{
  await rotateTable({select:`SELECT id,'tables' __table,qr_token_cipher FROM tables WHERE qr_token_cipher IS NOT NULL ORDER BY id`,fields:['qr_token_cipher']});
  await rotateTable({select:`SELECT id,'orders' __table,address_cipher,tracking_cipher FROM orders WHERE address_cipher IS NOT NULL OR tracking_cipher IS NOT NULL ORDER BY id`,fields:['address_cipher','tracking_cipher']});
  await rotateTable({select:`SELECT id,'delivery_quotes' __table,address_cipher FROM delivery_quotes WHERE address_cipher IS NOT NULL ORDER BY created_at,id`,fields:['address_cipher']});
  await rotateTable({select:`SELECT id,'whatsapp_sessions' __table,state_cipher FROM whatsapp_sessions ORDER BY id`,fields:['state_cipher']});
  await rotateTable({select:`SELECT id,'whatsapp_messages' __table,payload_cipher,reply_cipher FROM whatsapp_messages WHERE payload_cipher IS NOT NULL OR reply_cipher IS NOT NULL ORDER BY id`,fields:['payload_cipher','reply_cipher']});
  console.log(`Recifragem concluída. Registros alterados: ${rotated}`);
}finally{await pool.end();}
