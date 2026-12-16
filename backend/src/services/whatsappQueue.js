import {createHmac} from 'node:crypto';
import {pool,tx} from '../db/pool.js';
import {decryptJson,encryptJson,hmac,sha256,timingEqual} from '../core/security.js';
import {respondToWhatsApp} from './whatsappConversation.js';
import {sendWhatsAppText} from './whatsappProviders.js';

export function validWhatsAppSignature(body, signature, secret) {
  if (!Buffer.isBuffer(body) || typeof signature !== 'string' || !secret) return false;
  return timingEqual(signature,'sha256='+createHmac('sha256',secret).update(body).digest('hex'));
}

export function whatsappMessages(body, phoneId, now=Date.now()) {
  if (body?.object!=='whatsapp_business_account' || !Array.isArray(body.entry)) return [];
  const events = [];
  for (const entry of body.entry) {
    if (!Array.isArray(entry?.changes)) continue;
    for (const change of entry.changes) {
      const value=change?.value;
      if (change?.field!=='messages' || value?.metadata?.phone_number_id!==phoneId || !Array.isArray(value.messages)) continue;
      for (const message of value.messages) {
        if (typeof message?.id!=='string' || !/^wamid\.[A-Za-z0-9_.+\/=-]{1,250}$/.test(message.id) || !/^55\d{10,11}$/.test(message.from || '')) continue;
        const sentAt=Number(message.timestamp)*1000;
        if (!Number.isFinite(sentAt) || sentAt<now-23*3600_000 || sentAt>now+5*60_000) continue;
        // Ignore outgoing/status events and react only to customer-authored messages.
        if (['reaction','system','unsupported'].includes(message.type)) continue;
        const contact=Array.isArray(value.contacts) ? value.contacts.find(item=>item?.wa_id===message.from) : null;
        const text=message.type==='text' && typeof message.text?.body==='string' ? message.text.body.trim() : null;
        events.push({id:message.id,phone:message.from,sentAt,name:String(contact?.profile?.name || '').slice(0,120),
          text:text && text.length<=1200 ? text : null});
      }
    }
  }
  return events;
}

export async function enqueueWhatsApp(events, env) {
  if (!events.length) return;
  const rows=events.map(({id,...message})=>[
    sha256(id), hmac(message.phone,env.sessionSecret), encryptJson(message,env.dataKey),
  ]);
  await pool.query(`INSERT INTO whatsapp_messages(event_hash,contact_key,payload_cipher) VALUES ?
    ON DUPLICATE KEY UPDATE event_hash=event_hash`,[rows]);
}

const open = (cipher,env) => decryptJson(cipher,env.dataKey,env.previousDataKey);
const finish = row => pool.execute(`UPDATE whatsapp_messages SET completed_at=NOW(),payload_cipher=NULL,reply_cipher=NULL WHERE id=?`,[row.id]);

async function processMessage(row, env, respond, send) {
  const msg=open(row.payload_cipher,env);
  if (msg.sentAt<Date.now()-23*3600_000) return finish(row);
  const reply = row.reply_cipher ? open(row.reply_cipher,env).reply : await prepareReply(row,msg,env,respond);
  await send(env.whatsapp,msg.phone,reply);
  await finish(row);
}

async function prepareReply(row,msg,env,respond) {
  const [[active]]=await pool.execute('SELECT state_cipher FROM whatsapp_sessions WHERE id=? AND expires_at>NOW()',[row.contact_key]);
  const state=active ? open(active.state_cipher,env) : {};
  const {reply,state:next} = await respond({...msg,state,env});
  await tx(async c=>{
    if (Object.keys(next).length) {
      await c.execute(`INSERT INTO whatsapp_sessions(id,state_cipher,expires_at) VALUES(?,?,DATE_ADD(NOW(),INTERVAL 30 MINUTE))
        ON DUPLICATE KEY UPDATE state_cipher=VALUES(state_cipher),expires_at=VALUES(expires_at)`,[row.contact_key,encryptJson(next,env.dataKey)]);
    } else {
      await c.execute('DELETE FROM whatsapp_sessions WHERE id=?',[row.contact_key]);
    }
    await c.execute('UPDATE whatsapp_messages SET reply_cipher=?,attempts=0 WHERE id=?',[encryptJson({reply},env.dataKey),row.id]);
    row.attempts=0;
  });
  return reply;
}

export async function runWhatsAppJob(env, {respond=respondToWhatsApp,send=sendWhatsAppText}={}) {
  const lock=await pool.getConnection();
  let acquired=false;
  try {
    const [[result]]=await lock.query("SELECT GET_LOCK('kisabor_whatsapp_queue',0) AS acquired");
    if (result.acquired!==1) return false;
    acquired=true;
    const [[row]]=await lock.query(`SELECT e.id,e.contact_key,e.payload_cipher,e.reply_cipher,e.attempts
      FROM whatsapp_messages e
      WHERE e.completed_at IS NULL AND e.available_at<=NOW()
        AND NOT EXISTS(SELECT 1 FROM whatsapp_messages older WHERE older.contact_key=e.contact_key
          AND older.completed_at IS NULL AND older.id<e.id)
      ORDER BY e.id LIMIT 1`);
    if (!row) return false;
    try {
      await processMessage(row,env,respond,send);
    } catch {
      const attempts=Number(row.attempts)+1;
      if (attempts>=4) {
        await finish(row);
        console.warn('[whatsapp] Mensagem encerrada após quatro tentativas.',{messageId:row.id});
      } else {
        await pool.execute(`UPDATE whatsapp_messages SET attempts=?,available_at=DATE_ADD(NOW(),INTERVAL ? SECOND) WHERE id=?`,
          [attempts,10*2**(attempts-1),row.id]);
      }
    }
    return true;
  } finally {
    try {
      if (acquired) await lock.query("SELECT RELEASE_LOCK('kisabor_whatsapp_queue')");
      lock.release();
    } catch {
      lock.destroy();
    }
  }
}

export function startWhatsAppWorker(env) {
  let stopped=false;
  async function next() {
    let worked=false;
    try {
      worked=await runWhatsAppJob(env);
    } catch {
      console.warn('[whatsapp] Fila temporariamente indisponível.');
    }
    if (!stopped) setTimeout(next,worked?250:2000).unref();
  }
  void next();
  return ()=>{stopped=true};
}
