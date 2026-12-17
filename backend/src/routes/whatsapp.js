import express from 'express';
import {timingEqual} from '../core/security.js';
import {fail} from '../core/errors.js';
import {enqueueWhatsApp,validWhatsAppSignature,whatsappMessages} from '../services/whatsappQueue.js';

export function whatsappRouter(env, enqueue=enqueueWhatsApp) {
  const r=express.Router();
  r.get('/',(req,res)=>{
    const mode=req.query['hub.mode'], token=req.query['hub.verify_token'], challenge=req.query['hub.challenge'];
    if (mode!=='subscribe' || typeof token!=='string' || !timingEqual(token,env.whatsapp.verifyToken) ||
        typeof challenge!=='string' || !/^\d{1,100}$/.test(challenge)) return res.sendStatus(403);
    res.type('text/plain').send(challenge);
  });
  r.post('/',express.raw({type:'application/json',limit:'64kb',inflate:false}),async (req,res)=>{
    if (!validWhatsAppSignature(req.body,req.headers['x-hub-signature-256'],env.whatsapp.appSecret)) return res.sendStatus(403);
    let payload;
    try { payload=JSON.parse(req.body.toString('utf8')); }
    catch { fail('INVALID_JSON',400); }
    await enqueue(whatsappMessages(payload,env.whatsapp.phoneId),env);
    res.sendStatus(200);
  });
  return r;
}
