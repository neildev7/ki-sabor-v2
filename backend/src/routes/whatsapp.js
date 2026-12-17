import express from 'express';
import {timingEqual as compararEmTempoConstante} from '../core/security.js';
import {fail as falhar} from '../core/errors.js';
import {enqueueWhatsApp as enfileirarMensagemDoWhatsApp,validWhatsAppSignature as assinaturaValidaDoWhatsApp,whatsappMessages as mensagensDoWhatsApp} from '../services/whatsappQueue.js';

function roteadorDoWhatsApp(ambiente, enqueue=enfileirarMensagemDoWhatsApp) {
  const r=express.Router();
  r.get('/',(requisicao,resposta)=>{
    const mode=requisicao.query['hub.mode'], token=requisicao.query['hub.verify_token'], challenge=requisicao.query['hub.challenge'];
    if (mode!=='subscribe' || typeof token!=='string' || !compararEmTempoConstante(token,ambiente.whatsapp.verifyToken) ||
        typeof challenge!=='string' || !/^\d{1,100}$/.test(challenge)) return resposta.sendStatus(403);
    resposta.type('text/plain').send(challenge);
  });
  r.post('/',express.raw({type:'application/json',limit:'64kb',inflate:false}),async (requisicao,resposta)=>{
    if (!assinaturaValidaDoWhatsApp(requisicao.body,requisicao.headers['x-hub-signature-256'],ambiente.whatsapp.appSecret)) return resposta.sendStatus(403);
    let dadosPedido;
    try { dadosPedido=JSON.parse(requisicao.body.toString('utf8')); }
    catch { falhar('INVALID_JSON',400); }
    await enqueue(mensagensDoWhatsApp(dadosPedido,ambiente.whatsapp.phoneId),ambiente);
    resposta.sendStatus(200);
  });
  return r;
}

export { roteadorDoWhatsApp as whatsappRouter };
