import 'dotenv/config';
import { pool } from '../src/db/pool.js';
import { loadEnv } from '../src/config/env.js';
import { decryptJson, sha256 } from '../src/core/security.js';

const env=loadEnv();
const required=new Set();
const keys=[['current',env.dataKey],['previous',env.previousDataKey]].filter(([,k])=>k);

function fingerprint(key){return sha256(key).slice(0,24)}
function classify(payload){
  if(!payload)return;
  for(const [name,key] of keys){
    try{decryptJson(payload,key,'');required.add(fingerprint(key));return;}catch{}
  }
  throw new Error('Há dado cifrado que não pode ser aberto pelas chaves configuradas.');
}
async function scan(sql,fields){
  let offset=0;
  for(;;){
    const [rows]=await pool.query(`${sql} LIMIT 500 OFFSET ${offset}`);
    if(!rows.length)break;
    for(const row of rows)for(const field of fields)classify(row[field]);
    offset+=rows.length;
  }
}
try{
  await scan(`SELECT qr_token_cipher FROM tables WHERE qr_token_cipher IS NOT NULL ORDER BY id`,['qr_token_cipher']);
  await scan(`SELECT address_cipher,tracking_cipher FROM orders WHERE address_cipher IS NOT NULL OR tracking_cipher IS NOT NULL ORDER BY id`,['address_cipher','tracking_cipher']);
  await scan(`SELECT address_cipher FROM delivery_quotes WHERE address_cipher IS NOT NULL ORDER BY created_at,id`,['address_cipher']);
  await scan(`SELECT state_cipher FROM whatsapp_sessions ORDER BY id`,['state_cipher']);
  await scan(`SELECT payload_cipher,reply_cipher FROM whatsapp_messages WHERE payload_cipher IS NOT NULL OR reply_cipher IS NOT NULL ORDER BY id`,['payload_cipher','reply_cipher']);
  process.stdout.write(JSON.stringify({version:1,requiredKeyFingerprints:[...required].sort()}));
}finally{await pool.end();}
