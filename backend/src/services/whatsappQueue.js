import {createHmac} from 'node:crypto';
import {pool as conexoes,tx as transacao} from '../db/pool.js';
import {decryptJson as decifrarJson,encryptJson as cifrarJson,hmac,sha256,timingEqual as compararEmTempoConstante} from '../core/security.js';
import {respondToWhatsApp as responderNoWhatsApp} from './whatsappConversation.js';
import {sendWhatsAppText as enviarTextoNoWhatsApp} from './whatsappTransport.js';

function assinaturaValidaDoWhatsApp(corpo, signature, segredo) {
  if (!Buffer.isBuffer(corpo) || typeof signature !== 'string' || !segredo) return false;
  return compararEmTempoConstante(signature,'sha256='+createHmac('sha256',segredo).update(corpo).digest('hex'));
}

export { assinaturaValidaDoWhatsApp as validWhatsAppSignature };

function mensagensDoWhatsApp(corpo, numeroComercialId, agora=Date.now()) {
  if (corpo?.object!=='whatsapp_business_account' || !Array.isArray(corpo.entry)) return [];
  const eventos = [];
  for (const entrada of corpo.entry) {
    if (!Array.isArray(entrada?.changes)) continue;
    for (const change of entrada.changes) {
      const valor=change?.value;
      if (change?.field!=='messages' || valor?.metadata?.phone_number_id!==numeroComercialId || !Array.isArray(valor.messages)) continue;
      for (const mensagem of valor.messages) {
        if (typeof mensagem?.id!=='string' || !/^wamid\.[A-Za-z0-9_.+\/=-]{1,250}$/.test(mensagem.id) || !/^55\d{10,11}$/.test(mensagem.from || '')) continue;
        const sentAt=Number(mensagem.timestamp)*1000;
        if (!Number.isFinite(sentAt) || sentAt<agora-23*3600_000 || sentAt>agora+5*60_000) continue;
        // Processe apenas mensagens enviadas pelo cliente.
        if (['reaction','system','unsupported'].includes(mensagem.type)) continue;
        const contato=Array.isArray(valor.contacts) ? valor.contacts.find(item=>item?.wa_id===mensagem.from) : null;
        const texto=mensagem.type==='text' && typeof mensagem.text?.body==='string' ? mensagem.text.body.trim() : null;
        eventos.push({id:mensagem.id,phone:mensagem.from,sentAt,name:String(contato?.profile?.name || '').slice(0,120),
          text:texto && texto.length<=1200 ? texto : null});
      }
    }
  }
  return eventos;
}

export { mensagensDoWhatsApp as whatsappMessages };

async function enfileirarMensagemDoWhatsApp(eventos, ambiente) {
  if (!eventos.length) return;
  const linhas=eventos.map(({id,...mensagem})=>[
    sha256(id), hmac(mensagem.phone,ambiente.sessionSecret), cifrarJson(mensagem,ambiente.dataKey),
  ]);
  await conexoes.query(`INSERT INTO whatsapp_messages(event_hash,contact_key,payload_cipher) VALUES ?
    ON DUPLICATE KEY UPDATE event_hash=event_hash`,[linhas]);
}

export { enfileirarMensagemDoWhatsApp as enqueueWhatsApp };

const decifrarDaFila = (cipher,ambiente) => decifrarJson(cipher,ambiente.dataKey,ambiente.previousDataKey);
const concluirMensagem = linha => conexoes.execute(`UPDATE whatsapp_messages SET completed_at=NOW(),payload_cipher=NULL,reply_cipher=NULL WHERE id=?`,[linha.id]);

async function processarMensagem(linha, ambiente, respond, enviar) {
  const msg=decifrarDaFila(linha.payload_cipher,ambiente);
  if (msg.sentAt<Date.now()-23*3600_000) return concluirMensagem(linha);
  const respostaAoCliente = linha.reply_cipher ? decifrarDaFila(linha.reply_cipher,ambiente).reply : await prepararResposta(linha,msg,ambiente,respond);
  await enviar(ambiente.whatsapp,msg.phone,respostaAoCliente);
  await concluirMensagem(linha);
}

async function prepararResposta(linha,msg,ambiente,respond) {
  const [[ativo]]=await conexoes.execute('SELECT state_cipher FROM whatsapp_sessions WHERE id=? AND expires_at>NOW()',[linha.contact_key]);
  const estado=ativo ? decifrarDaFila(ativo.state_cipher,ambiente) : {};
  const {reply: respostaAoCliente,state:proximo} = await respond({...msg,state: estado,env: ambiente});
  await transacao(async c=>{
    if (Object.keys(proximo).length) {
      await c.execute(`INSERT INTO whatsapp_sessions(id,state_cipher,expires_at) VALUES(?,?,DATE_ADD(NOW(),INTERVAL 30 MINUTE))
        ON DUPLICATE KEY UPDATE state_cipher=VALUES(state_cipher),expires_at=VALUES(expires_at)`,[linha.contact_key,cifrarJson(proximo,ambiente.dataKey)]);
    } else {
      await c.execute('DELETE FROM whatsapp_sessions WHERE id=?',[linha.contact_key]);
    }
    await c.execute('UPDATE whatsapp_messages SET reply_cipher=?,attempts=0 WHERE id=?',[cifrarJson({reply: respostaAoCliente},ambiente.dataKey),linha.id]);
    linha.attempts=0;
  });
  return respostaAoCliente;
}

async function processarFilaDoWhatsApp(
  ambiente,
  {respond=responderNoWhatsApp,send: enviar=enviarTextoNoWhatsApp}={}
) {
  const bloqueio=await conexoes.getConnection();
  let acquired=false;
  try {
    const [[resultado]]=await bloqueio.query("SELECT GET_LOCK('kisabor_whatsapp_queue',0) AS acquired");
    if (resultado.acquired!==1) return false;
    acquired=true;
    const [[linha]]=await bloqueio.query(`SELECT e.id,e.contact_key,e.payload_cipher,e.reply_cipher,e.attempts
      FROM whatsapp_messages e
      WHERE e.completed_at IS NULL AND e.available_at<=NOW()
        AND NOT EXISTS(SELECT 1 FROM whatsapp_messages older WHERE older.contact_key=e.contact_key
          AND older.completed_at IS NULL AND older.id<e.id)
      ORDER BY e.id LIMIT 1`);
    if (!linha) return false;
    try {
      await processarMensagem(linha,ambiente,respond,enviar);
    } catch {
      const attempts=Number(linha.attempts)+1;
      if (attempts>=4) {
        await concluirMensagem(linha);
        console.warn('[whatsapp] Mensagem encerrada após quatro tentativas.',{messageId:linha.id});
      } else {
        await conexoes.execute(`UPDATE whatsapp_messages SET attempts=?,available_at=DATE_ADD(NOW(),INTERVAL ? SECOND) WHERE id=?`,
          [attempts,10*2**(attempts-1),linha.id]);
      }
    }
    return true;
  } finally {
    try {
      if (acquired) await bloqueio.query("SELECT RELEASE_LOCK('kisabor_whatsapp_queue')");
      bloqueio.release();
    } catch {
      bloqueio.destroy();
    }
  }
}

export { processarFilaDoWhatsApp as runWhatsAppJob };

function iniciarFilaDoWhatsApp(ambiente) {
  let stopped=false;
  async function proximo() {
    let worked=false;
    try {
      worked=await processarFilaDoWhatsApp(ambiente);
    } catch {
      console.warn('[whatsapp] Fila temporariamente indisponível.');
    }
    if (!stopped) setTimeout(proximo,worked?250:2000).unref();
  }
  void proximo();
  return ()=>{stopped=true};
}

export { iniciarFilaDoWhatsApp as startWhatsAppWorker };
