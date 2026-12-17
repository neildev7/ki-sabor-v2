import fs from 'node:fs/promises';
import caminho from 'node:path';
import crypto from 'node:crypto';
import { pool as conexoes } from '../db/pool.js';
import { loadEnv as carregarAmbiente } from '../config/env.js';
import { deliveryConfigurationReady } from '../core/operationPolicy.js';
export async function expectedMigrations(){
 const diretorio=new URL('../../../database/migrations/',import.meta.url); const nomes=(await fs.readdir(diretorio)).filter(x=>x.endsWith('.sql')).sort(); const saida=[];
 for(const nome of nomes){const sql=await fs.readFile(new URL(nome,diretorio),'utf8');saida.push({name: nome,sha256:crypto.createHash('sha256').update(sql).digest('hex')});} return saida;
}

async function verificarProntidao() {
  const checks=[];
  try{await conexoes.query('SELECT 1');checks.push(ok('mysql'));}catch(e){checks.push(bloqueio('mysql','Banco indisponível'));return resultado(checks);}
  const esperado=await expectedMigrations();
  try{
    const [linhas]=await conexoes.query(`SELECT name, checksum, state FROM schema_migrations ORDER BY name`);
    const by=new Map(linhas.map(r=>[r.name,r]));
    for(const m of esperado){const r=by.get(m.name);if(!r)checks.push(bloqueio('migration:'+m.name,'Migration ausente'));else if(r.state!=='APPLIED')checks.push(bloqueio('migration:'+m.name,`Estado ${r.state}`));else if(r.checksum!==m.sha256)checks.push(bloqueio('migration:'+m.name,'Checksum divergente'));else checks.push(ok('migration:'+m.name));}
    for(const r of linhas)if(!esperado.some(m=>m.name===r.name))checks.push(bloqueio('migration-unknown:'+r.name,'Migration desconhecida no banco'));
  }catch(e){checks.push(bloqueio('migrations','schema_migrations ausente ou inacessível'));}
  try{const [linhas]=await conexoes.query(`SELECT PRIVILEGE_TYPE FROM information_schema.USER_PRIVILEGES WHERE GRANTEE=CONCAT("'",SUBSTRING_INDEX(CURRENT_USER(),'@',1),"'@'",SUBSTRING_INDEX(CURRENT_USER(),'@',-1),"'") UNION ALL SELECT PRIVILEGE_TYPE FROM information_schema.SCHEMA_PRIVILEGES WHERE TABLE_SCHEMA=DATABASE() AND GRANTEE=CONCAT("'",SUBSTRING_INDEX(CURRENT_USER(),'@',1),"'@'",SUBSTRING_INDEX(CURRENT_USER(),'@',-1),"'") UNION ALL SELECT PRIVILEGE_TYPE FROM information_schema.TABLE_PRIVILEGES WHERE TABLE_SCHEMA=DATABASE() AND GRANTEE=CONCAT("'",SUBSTRING_INDEX(CURRENT_USER(),'@',1),"'@'",SUBSTRING_INDEX(CURRENT_USER(),'@',-1),"'")`);const ddl=linhas.map(r=>String(r.PRIVILEGE_TYPE).toUpperCase()).filter(x=>['CREATE','ALTER','DROP','INDEX','TRIGGER','REFERENCES','CREATE VIEW','CREATE ROUTINE','ALTER ROUTINE','EVENT'].includes(x));checks.push(ddl.length?bloqueio('mysql-runtime-privileges',`Usuário runtime possui DDL: ${[...new Set(ddl)].join(', ')}`):ok('mysql-runtime-privileges'));}catch{checks.push(bloqueio('mysql-runtime-privileges','Não foi possível auditar privilégios'));}
  try{const [[linha]]=await conexoes.query(`SELECT value_json FROM settings WHERE setting_key='operation'`);const operacao=linha?(typeof linha.value_json==='string'?JSON.parse(linha.value_json):linha.value_json):{};const ambiente=carregarAmbiente();checks.push(ambiente.demoDelivery||deliveryConfigurationReady(operacao,ambiente.googleRoutesKey)?ok('delivery-provider-config'):bloqueio('delivery-provider-config','Delivery ativo sem GOOGLE_ROUTES_API_KEY'));}catch{checks.push(bloqueio('delivery-provider-config','Não foi possível validar configuração do delivery'));}
  return resultado(checks);
}

export { verificarProntidao as technicalReadiness };
function ok(nome){return {name: nome,status:'OK'};}function bloqueio(nome,mensagem){return {name: nome,status:'BLOCK',message: mensagem};}function resultado(checks){return{ready:!checks.some(c=>c.status==='BLOCK'),checks}}
