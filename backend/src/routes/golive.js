import { Router } from 'express';import { roles as papeis } from '../middleware/auth.js';import { goLiveChecklist as verificarImplantacao } from '../services/golive.js';
function roteadorDeImplantacao(ambiente) {const r=Router();r.get('/',papeis('MANAGER'),async(requisicao,resposta,proximo)=>{try{resposta.json(await verificarImplantacao(ambiente))}catch(e){proximo(e)}});return r;}
export { roteadorDeImplantacao as goLiveRouter };
