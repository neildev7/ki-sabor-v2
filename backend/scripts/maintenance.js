import 'dotenv/config';
import {parseDbJson as interpretarJsonDoBanco} from '../src/core/dbJson.js';
import fs from 'node:fs/promises';
import caminho from 'node:path';
import { pool as conexoes } from '../src/db/pool.js';
import { loadEnv as carregarAmbiente } from '../src/config/env.js';
const ambiente=carregarAmbiente();
const [[operacao]]=await conexoes.execute(`SELECT value_json FROM settings WHERE setting_key='operation'`);const cfg=operacao?interpretarJsonDoBanco(operacao.value_json):{};const days=Math.max(30,Math.min(365,Number(cfg.retentionDays||90)));
await conexoes.query(`DELETE FROM sessions WHERE expires_at<NOW()`);
await conexoes.query(`DELETE FROM table_sessions WHERE expires_at<NOW()`);
await conexoes.query(`DELETE FROM table_admissions WHERE expires_at<NOW()`);
await conexoes.query(`DELETE FROM whatsapp_sessions WHERE expires_at<NOW()`);
await conexoes.query(`DELETE FROM whatsapp_messages WHERE created_at<DATE_SUB(NOW(),INTERVAL 7 DAY)`);
await conexoes.query(`DELETE FROM device_heartbeats WHERE last_seen_at<DATE_SUB(NOW(),INTERVAL 30 DAY)`);
await conexoes.execute(`DELETE FROM service_calls WHERE status='RESOLVED' AND resolved_at<DATE_SUB(NOW(),INTERVAL ? DAY)`,[days]);
await conexoes.query(`DELETE FROM idempotency_keys WHERE expires_at<NOW()`);
await conexoes.query(`DELETE FROM courier_locations WHERE recorded_at<DATE_SUB(NOW(),INTERVAL 6 HOUR)`);
await conexoes.query(`DELETE FROM delivery_quotes WHERE (used_at IS NOT NULL AND used_at<DATE_SUB(NOW(),INTERVAL 1 DAY)) OR (used_at IS NULL AND expires_at<DATE_SUB(NOW(),INTERVAL 1 DAY))`);
// Remova os cadastros inativos quando o prazo de retenção vencer.
// Um pedido recente mantém o cadastro ativo. Os pedidos antigos são anonimizados abaixo.
await conexoes.execute(`DELETE c FROM customers c WHERE c.updated_at<DATE_SUB(NOW(),INTERVAL ? DAY)
  AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_phone=c.phone AND o.created_at>=DATE_SUB(NOW(),INTERVAL ? DAY))`,[days,days]);
await conexoes.execute(`UPDATE orders SET customer_name=NULL,customer_phone=NULL,address_cipher=NULL,tracking_hash=NULL,tracking_cipher=NULL WHERE created_at<DATE_SUB(NOW(),INTERVAL ? DAY) AND (customer_name IS NOT NULL OR customer_phone IS NOT NULL OR address_cipher IS NOT NULL OR tracking_hash IS NOT NULL OR tracking_cipher IS NOT NULL)`,[days]);
await conexoes.execute(`DELETE i FROM order_identities i JOIN orders o ON o.id=i.order_id
  WHERE o.created_at<DATE_SUB(NOW(),INTERVAL ? DAY)`,[days]);
await conexoes.execute(`UPDATE ratings r JOIN orders o ON o.id=r.order_id SET r.comment=NULL,r.anonymized_at=NOW() WHERE r.anonymized_at IS NULL AND o.created_at<DATE_SUB(NOW(),INTERVAL ? DAY)`,[days]);
await limparArquivosOrfaos();
console.log(`Manutenção concluída. Prazo de retenção: ${days} dias`);await conexoes.end();

async function limparArquivosOrfaos(){
  await fs.mkdir(ambiente.uploadDir,{recursive:true,mode:0o750});
  const [linhas]=await conexoes.query(`SELECT image_path FROM products WHERE image_path LIKE '/uploads/%'`);
  const usado=new Set(linhas.map(x=>caminho.basename(x.image_path)));
  const agora=Date.now();
  for(const entrada of await fs.readdir(ambiente.uploadDir,{withFileTypes:true})){
    if(!entrada.isFile()||usado.has(entrada.name)||!/^[-_A-Za-z0-9]{20,40}\.(jpg|png|webp)$/.test(entrada.name))continue;
    const full=caminho.join(ambiente.uploadDir,entrada.name);const st=await fs.stat(full).catch(()=>null);if(st&&agora-st.mtimeMs>24*60*60*1000)await fs.unlink(full).catch(()=>{});
  }
}
