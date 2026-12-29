import 'dotenv/config';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import mysql from 'mysql2/promise';
import { loadEnv as carregarAmbiente } from '../src/config/env.js';
import { preflightMigrationSequence as verificarSequenciaDeMigracoes } from '../src/core/migrationPreflight.js';

const ambiente=carregarAmbiente();
const c=await mysql.createConnection({...ambiente.db,multipleStatements:true,allowPublicKeyRetrieval:process.env.NODE_ENV!=='production',ssl:process.env.NODE_ENV==='production'?{rejectUnauthorized:false}:undefined});
let bloqueado=false;
try{
  await c.query(`CREATE TABLE IF NOT EXISTS schema_migrations(name VARCHAR(255) PRIMARY KEY,checksum CHAR(64) NOT NULL,state ENUM('RUNNING','APPLIED','FAILED') NOT NULL,applied_at DATETIME NULL,error_text TEXT NULL) ENGINE=InnoDB`);
  const [got]=await c.query(`SELECT GET_LOCK('ki_sabor_migrations',30) ok`);if(!got[0].ok)throw new Error('Não foi possível obter o bloqueio de migração');bloqueado=true;
  const nomes=(await fs.readdir(new URL('../../database/migrations/',import.meta.url))).filter(x=>x.endsWith('.sql')).sort();
  const migracoes=new Map();
  for(const nome of nomes){const sql=await fs.readFile(new URL('../../database/migrations/'+nome,import.meta.url),'utf8');migracoes.set(nome,{sql,checksum:crypto.createHash('sha256').update(sql).digest('hex')});}
  const [registradas]=await c.query(`SELECT name,checksum,state FROM schema_migrations ORDER BY name`);
  for(const linha of registradas){const local=migracoes.get(linha.name);if(!local)throw new Error(`Migração desconhecida no banco: ${linha.name}`);if(linha.state!=='APPLIED')throw new Error(`${linha.name} está em ${linha.state}. É necessária recuperação manual`);if(linha.checksum!==local.checksum)throw new Error(`${linha.name} checksum divergente`);}
  const applied=new Set(registradas.map(x=>x.name));
  const pendente=nomes.filter(nome=>!applied.has(nome)).map(nome=>({name: nome,sql:migracoes.get(nome).sql}));
  const [colunasDoBanco]=await c.execute(`SELECT TABLE_NAME AS table_name,column_name AS column_name FROM information_schema.columns WHERE table_schema=?`,[ambiente.db.database]);
  const [indicesDoBanco]=await c.execute(`SELECT TABLE_NAME AS table_name,index_name AS index_name FROM information_schema.statistics WHERE table_schema=?`,[ambiente.db.database]);
  const [restricoesDoBanco]=await c.execute(`SELECT TABLE_NAME AS table_name,constraint_name AS constraint_name FROM information_schema.table_constraints WHERE table_schema=? AND constraint_type='FOREIGN KEY'`,[ambiente.db.database]);
  const esquema={tables:new Map()};
  for(const linha of colunasDoBanco){const nomeTabela=String(linha.table_name).toLowerCase();if(!esquema.tables.has(nomeTabela))esquema.tables.set(nomeTabela,{columns:new Set(),indexes:new Set(),constraints:new Set()});esquema.tables.get(nomeTabela).columns.add(String(linha.column_name).toLowerCase());}
  for(const linha of indicesDoBanco){const nomeTabela=String(linha.table_name).toLowerCase();if(!esquema.tables.has(nomeTabela))esquema.tables.set(nomeTabela,{columns:new Set(),indexes:new Set(),constraints:new Set()});esquema.tables.get(nomeTabela).indexes.add(String(linha.index_name).toLowerCase());}
  for(const linha of restricoesDoBanco){const nomeTabela=String(linha.table_name).toLowerCase();if(!esquema.tables.has(nomeTabela))esquema.tables.set(nomeTabela,{columns:new Set(),indexes:new Set(),constraints:new Set()});esquema.tables.get(nomeTabela).constraints.add(String(linha.constraint_name).toLowerCase());}
  verificarSequenciaDeMigracoes({schema: esquema,migrations:pendente});
  for(const nome of nomes){if(applied.has(nome))continue;const {sql,checksum}=migracoes.get(nome);await c.execute(`INSERT INTO schema_migrations(name,checksum,state) VALUES(?,?,'RUNNING')`,[nome,checksum]);try{await c.query(sql);await c.execute(`UPDATE schema_migrations SET state='APPLIED',applied_at=NOW(),error_text=NULL WHERE name=?`,[nome]);}catch(e){await c.execute(`UPDATE schema_migrations SET state='FAILED',error_text=? WHERE name=?`,[String(e.message).slice(0,2000),nome]);throw e;}}
}finally{if(bloqueado){try{await c.query(`SELECT RELEASE_LOCK('ki_sabor_migrations')`)}catch{}}await c.end();}
