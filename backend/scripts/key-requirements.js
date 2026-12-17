import 'dotenv/config';
import { pool as conexoes } from '../src/db/pool.js';
import { loadEnv as carregarAmbiente } from '../src/config/env.js';
import { decryptJson as decifrarJson, sha256 } from '../src/core/security.js';

const ambiente=carregarAmbiente();
const obrigatorio=new Set();
const chaves=[['current',ambiente.dataKey],['previous',ambiente.previousDataKey]].filter(([,k])=>k);

function impressaoDigital(chave){return sha256(chave).slice(0,24);}
function classificar(dadosPedido){
  if(!dadosPedido)return;
  for(const [nome,chave] of chaves){
    try{decifrarJson(dadosPedido,chave,'');obrigatorio.add(impressaoDigital(chave));return;}catch{}
  }
  throw new Error('Há dado cifrado que não pode ser aberto pelas chaves configuradas.');
}
async function examinar(sql,campos){
  let offset=0;
  for(;;){
    const [linhas]=await conexoes.query(`${sql} LIMIT 500 OFFSET ${offset}`);
    if(!linhas.length)break;
    for(const linha of linhas)for(const campo of campos)classificar(linha[campo]);
    offset+=linhas.length;
  }
}
try{
  await examinar(`SELECT qr_token_cipher FROM tables WHERE qr_token_cipher IS NOT NULL ORDER BY id`,['qr_token_cipher']);
  await examinar(`SELECT address_cipher,tracking_cipher FROM orders WHERE address_cipher IS NOT NULL OR tracking_cipher IS NOT NULL ORDER BY id`,['address_cipher','tracking_cipher']);
  await examinar(`SELECT cpf_cipher FROM order_identities ORDER BY order_id`,['cpf_cipher']);
  await examinar(`SELECT address_cipher FROM delivery_quotes WHERE address_cipher IS NOT NULL ORDER BY created_at,id`,['address_cipher']);
  await examinar(`SELECT state_cipher FROM whatsapp_sessions ORDER BY id`,['state_cipher']);
  await examinar(`SELECT payload_cipher,reply_cipher FROM whatsapp_messages WHERE payload_cipher IS NOT NULL OR reply_cipher IS NOT NULL ORDER BY id`,['payload_cipher','reply_cipher']);
  process.stdout.write(JSON.stringify({version:1,requiredKeyFingerprints:[...obrigatorio].sort()}));
}finally{await conexoes.end();}
