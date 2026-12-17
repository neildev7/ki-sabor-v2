import { Router } from 'express';import { technicalReadiness as verificarProntidao } from '../services/readiness.js';
function roteadorDeSaude() {const r=Router();r.get('/live',(requisicao,resposta)=>resposta.json({ok:true}));r.get('/ready',async(requisicao,resposta,proximo)=>{try{const saida=await verificarProntidao();resposta.status(saida.ready?200:503).json({ready:saida.ready});}catch(e){proximo(e)}});return r;}
export { roteadorDeSaude as healthRouter };
