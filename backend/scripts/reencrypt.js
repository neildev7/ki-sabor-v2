import 'dotenv/config';
import { pool as conexoes,tx as transacao } from '../src/db/pool.js';
import { loadEnv as carregarAmbiente } from '../src/config/env.js';
import { decryptJson as decifrarJson,encryptJson as cifrarJson } from '../src/core/security.js';
const ambiente=carregarAmbiente();if(!ambiente.previousDataKey)throw new Error('DATA_ENCRYPTION_KEY_PREVIOUS não configurada.');
function needsRotation(dadosPedido){if(!dadosPedido)return null;try{decifrarJson(dadosPedido,ambiente.dataKey,'');return null}catch{}return decifrarJson(dadosPedido,ambiente.previousDataKey,'');}
let rotated=0;
async function rotateTable({select: selecionar,fields: campos,update,idField='id'}){
  let offset=0;
  for(;;){const [linhas]=await conexoes.query(`${selecionar} LIMIT 250 OFFSET ${offset}`);if(!linhas.length)break;
    for(const linha of linhas){const changes={};for(const campo of campos){const plain=needsRotation(linha[campo]);if(plain!==null)changes[campo]=cifrarJson(plain,ambiente.dataKey)}if(Object.keys(changes).length){await transacao(async c=>{const sets=Object.keys(changes).map(k=>`${k}=?`).join(',');await c.execute(`UPDATE ${linha.__table} SET ${sets} WHERE ${idField}=?`,[...Object.values(changes),linha[idField]])});rotated++;}}
    offset+=linhas.length;
  }
}
try{
  await rotateTable({select:`SELECT id,'tables' __table,qr_token_cipher FROM tables WHERE qr_token_cipher IS NOT NULL ORDER BY id`,fields:['qr_token_cipher']});
  await rotateTable({select:`SELECT id,'orders' __table,address_cipher,tracking_cipher FROM orders WHERE address_cipher IS NOT NULL OR tracking_cipher IS NOT NULL ORDER BY id`,fields:['address_cipher','tracking_cipher']});
  await rotateTable({select:`SELECT order_id,'order_identities' __table,cpf_cipher FROM order_identities ORDER BY order_id`,fields:['cpf_cipher'],idField:'order_id'});
  await rotateTable({select:`SELECT id,'delivery_quotes' __table,address_cipher FROM delivery_quotes WHERE address_cipher IS NOT NULL ORDER BY created_at,id`,fields:['address_cipher']});
  await rotateTable({select:`SELECT id,'whatsapp_sessions' __table,state_cipher FROM whatsapp_sessions ORDER BY id`,fields:['state_cipher']});
  await rotateTable({select:`SELECT id,'whatsapp_messages' __table,payload_cipher,reply_cipher FROM whatsapp_messages WHERE payload_cipher IS NOT NULL OR reply_cipher IS NOT NULL ORDER BY id`,fields:['payload_cipher','reply_cipher']});
  console.log(`Recifragem concluída. Registros alterados: ${rotated}`);
}finally{await conexoes.end();}
