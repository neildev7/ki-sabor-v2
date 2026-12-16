import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { pool } from '../db/pool.js';
import { loadEnv } from '../config/env.js';
import { deliveryConfigurationReady } from '../core/operationPolicy.js';
export async function expectedMigrations(){
 const dir=new URL('../../../database/migrations/',import.meta.url); const names=(await fs.readdir(dir)).filter(x=>x.endsWith('.sql')).sort(); const out=[];
 for(const name of names){const sql=await fs.readFile(new URL(name,dir),'utf8');out.push({name,sha256:crypto.createHash('sha256').update(sql).digest('hex')});} return out;
}
export async function technicalReadiness(){
  const checks=[];
  try{await pool.query('SELECT 1');checks.push(ok('mysql'));}catch(e){checks.push(block('mysql','Banco indisponível'));return result(checks);}
  const expected=await expectedMigrations();
  try{
    const [rows]=await pool.query(`SELECT name, checksum, state FROM schema_migrations ORDER BY name`);
    const by=new Map(rows.map(r=>[r.name,r]));
    for(const m of expected){const r=by.get(m.name);if(!r)checks.push(block('migration:'+m.name,'Migration ausente'));else if(r.state!=='APPLIED')checks.push(block('migration:'+m.name,`Estado ${r.state}`));else if(r.checksum!==m.sha256)checks.push(block('migration:'+m.name,'Checksum divergente'));else checks.push(ok('migration:'+m.name));}
    for(const r of rows)if(!expected.some(m=>m.name===r.name))checks.push(block('migration-unknown:'+r.name,'Migration desconhecida no banco'));
  }catch(e){checks.push(block('migrations','schema_migrations ausente ou inacessível'));}
  try{const [rows]=await pool.query(`SELECT PRIVILEGE_TYPE FROM information_schema.USER_PRIVILEGES WHERE GRANTEE=CONCAT("'",SUBSTRING_INDEX(CURRENT_USER(),'@',1),"'@'",SUBSTRING_INDEX(CURRENT_USER(),'@',-1),"'") UNION ALL SELECT PRIVILEGE_TYPE FROM information_schema.SCHEMA_PRIVILEGES WHERE TABLE_SCHEMA=DATABASE() AND GRANTEE=CONCAT("'",SUBSTRING_INDEX(CURRENT_USER(),'@',1),"'@'",SUBSTRING_INDEX(CURRENT_USER(),'@',-1),"'") UNION ALL SELECT PRIVILEGE_TYPE FROM information_schema.TABLE_PRIVILEGES WHERE TABLE_SCHEMA=DATABASE() AND GRANTEE=CONCAT("'",SUBSTRING_INDEX(CURRENT_USER(),'@',1),"'@'",SUBSTRING_INDEX(CURRENT_USER(),'@',-1),"'")`);const ddl=rows.map(r=>String(r.PRIVILEGE_TYPE).toUpperCase()).filter(x=>['CREATE','ALTER','DROP','INDEX','TRIGGER','REFERENCES','CREATE VIEW','CREATE ROUTINE','ALTER ROUTINE','EVENT'].includes(x));checks.push(ddl.length?block('mysql-runtime-privileges',`Usuário runtime possui DDL: ${[...new Set(ddl)].join(', ')}`):ok('mysql-runtime-privileges'));}catch{checks.push(block('mysql-runtime-privileges','Não foi possível auditar privilégios'));}
  try{const [[row]]=await pool.query(`SELECT value_json FROM settings WHERE setting_key='operation'`);const operation=row?(typeof row.value_json==='string'?JSON.parse(row.value_json):row.value_json):{};const env=loadEnv();checks.push(env.demoDelivery||deliveryConfigurationReady(operation,env.googleRoutesKey)?ok('delivery-provider-config'):block('delivery-provider-config','Delivery ativo sem GOOGLE_ROUTES_API_KEY'));}catch{checks.push(block('delivery-provider-config','Não foi possível validar configuração do delivery'));}
  return result(checks);
}
function ok(name){return{name,status:'OK'}}function block(name,message){return{name,status:'BLOCK',message}}function result(checks){return{ready:!checks.some(c=>c.status==='BLOCK'),checks}}
