import { pool as conexoes } from '../db/pool.js';import { parseDbJson as interpretarJsonDoBanco } from '../core/dbJson.js';import { technicalReadiness as verificarProntidao } from './readiness.js';import { isPublicProductionOrigin as origemPublicaDeProducao } from '../config/env.js';

async function verificarImplantacao(ambiente) {const checks=[];const add=(nome,status,mensagem)=>checks.push({name: nome,status,message: mensagem});
 add('HTTPS/domínio',origemPublicaDeProducao(ambiente.appOrigin)?'OK':'BLOCK','Produção exige domínio HTTPS público real; endereços locais/reservados não são aceitos.');
 add('Node 24',process.versions.node.startsWith('24.')?'OK':'BLOCK',`Runtime atual: Node ${process.versions.node}`);
 const pronto=await verificarProntidao();for(const c of pronto.checks)checks.push(c);
 const [[mesas]]=await conexoes.query(`SELECT COUNT(*) n,SUM(qr_token_hash IS NOT NULL AND qr_token_cipher IS NOT NULL) qr FROM tables WHERE active=1`);add('40 mesas e QR',Number(mesas.n)===40&&Number(mesas.qr)===40?'OK':'BLOCK',`${mesas.n} mesas / ${mesas.qr} QR`);
 const [[operacao]]=await conexoes.execute(`SELECT value_json FROM settings WHERE setting_key='operation'`);const cfg=operacao?interpretarJsonDoBanco(operacao.value_json):{};const deliveryActive=!cfg.pauseDelivery;
 const [papeis]=await conexoes.query(`SELECT role,COUNT(*) n FROM users WHERE active=1 GROUP BY role`);const have=new Map(papeis.map(x=>[x.role,Number(x.n)]));const requiredRoles=['MANAGER','CASHIER','KITCHEN','PIZZAIOLO','EXPEDITION','WAITER',...(deliveryActive?['DELIVERY','COURIER']:[])];for(const papel of requiredRoles)add(`Equipe ${papel}`,have.get(papel)>0?'OK':'BLOCK','Cadastre pelo menos um usuário ativo.');
 const [[horario]]=await conexoes.query(`SELECT COUNT(*) n,COUNT(DISTINCT channel) channels FROM operation_schedule WHERE active=1`);add('Agenda operacional',Number(horario.n)>0&&Number(horario.channels)===3?'OK':'BLOCK',`${horario.n} janela(s) / ${horario.channels} canal(is).`);
 const [[menu]]=await conexoes.query(`SELECT SUM(image_path IS NULL) no_photo,SUM(food_info_reviewed=0) food_review FROM products WHERE available=1`);add('Fotos do cardápio',Number(menu.no_photo||0)===0?'OK':'ATTENTION',`${menu.no_photo||0} item(ns) sem foto real.`);add('Informação alimentar',Number(menu.food_review||0)===0?'OK':'ATTENTION',`${menu.food_review||0} item(ns) ainda não revisados.`);
 add('Google Routes',!deliveryActive||!!ambiente.googleRoutesKey?'OK':'BLOCK','Necessário quando delivery estiver ativo.');add('Contato de privacidade',ambiente.privacyContact?'OK':'BLOCK','Configure PRIVACY_CONTACT antes do go-live.');
 add('Emissor fiscal real','BLOCK','Emissor fiscal real da Ki-Sabor ainda não está integrado/homologado.');
 return{status:checks.some(c=>c.status==='BLOCK')?'BLOCK':checks.some(c=>c.status==='ATTENTION')?'ATTENTION':'OK',checks};}

export { verificarImplantacao as goLiveChecklist };
