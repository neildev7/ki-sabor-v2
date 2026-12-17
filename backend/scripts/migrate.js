import 'dotenv/config';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import mysql from 'mysql2/promise';
import { loadEnv } from '../src/config/env.js';
import { preflightMigrationSequence } from '../src/core/migrationPreflight.js';

const env=loadEnv();
const c=await mysql.createConnection({...env.db,multipleStatements:true});
let locked=false;
try{
  await c.query(`CREATE TABLE IF NOT EXISTS schema_migrations(name VARCHAR(255) PRIMARY KEY,checksum CHAR(64) NOT NULL,state ENUM('RUNNING','APPLIED','FAILED') NOT NULL,applied_at DATETIME NULL,error_text TEXT NULL) ENGINE=InnoDB`);
  const [got]=await c.query(`SELECT GET_LOCK('ki_sabor_migrations',30) ok`);if(!got[0].ok)throw new Error('Migration lock unavailable');locked=true;
  const names=(await fs.readdir(new URL('../../database/migrations/',import.meta.url))).filter(x=>x.endsWith('.sql')).sort();
  const migrations=new Map();
  for(const name of names){const sql=await fs.readFile(new URL('../../database/migrations/'+name,import.meta.url),'utf8');migrations.set(name,{sql,checksum:crypto.createHash('sha256').update(sql).digest('hex')});}
  const [registered]=await c.query(`SELECT name,checksum,state FROM schema_migrations ORDER BY name`);
  for(const row of registered){const local=migrations.get(row.name);if(!local)throw new Error(`Unknown migration in database: ${row.name}`);if(row.state!=='APPLIED')throw new Error(`${row.name} is ${row.state}; manual recovery required`);if(row.checksum!==local.checksum)throw new Error(`${row.name} checksum mismatch`);}
  const applied=new Set(registered.map(x=>x.name));
  const pending=names.filter(name=>!applied.has(name)).map(name=>({name,sql:migrations.get(name).sql}));
  const [schemaRows]=await c.execute(`SELECT TABLE_NAME AS table_name,column_name AS column_name FROM information_schema.columns WHERE table_schema=?`,[env.db.database]);
  const [indexRows]=await c.execute(`SELECT TABLE_NAME AS table_name,index_name AS index_name FROM information_schema.statistics WHERE table_schema=?`,[env.db.database]);
  const [constraintRows]=await c.execute(`SELECT TABLE_NAME AS table_name,constraint_name AS constraint_name FROM information_schema.table_constraints WHERE table_schema=? AND constraint_type='FOREIGN KEY'`,[env.db.database]);
  const schema={tables:new Map()};
  for(const row of schemaRows){const table=String(row.table_name).toLowerCase();if(!schema.tables.has(table))schema.tables.set(table,{columns:new Set(),indexes:new Set(),constraints:new Set()});schema.tables.get(table).columns.add(String(row.column_name).toLowerCase());}
  for(const row of indexRows){const table=String(row.table_name).toLowerCase();if(!schema.tables.has(table))schema.tables.set(table,{columns:new Set(),indexes:new Set(),constraints:new Set()});schema.tables.get(table).indexes.add(String(row.index_name).toLowerCase());}
  for(const row of constraintRows){const table=String(row.table_name).toLowerCase();if(!schema.tables.has(table))schema.tables.set(table,{columns:new Set(),indexes:new Set(),constraints:new Set()});schema.tables.get(table).constraints.add(String(row.constraint_name).toLowerCase());}
  preflightMigrationSequence({schema,migrations:pending});
  for(const name of names){if(applied.has(name))continue;const {sql,checksum}=migrations.get(name);await c.execute(`INSERT INTO schema_migrations(name,checksum,state) VALUES(?,?,'RUNNING')`,[name,checksum]);try{await c.query(sql);await c.execute(`UPDATE schema_migrations SET state='APPLIED',applied_at=NOW(),error_text=NULL WHERE name=?`,[name]);}catch(e){await c.execute(`UPDATE schema_migrations SET state='FAILED',error_text=? WHERE name=?`,[String(e.message).slice(0,2000),name]);throw e;}}
}finally{if(locked){try{await c.query(`SELECT RELEASE_LOCK('ki_sabor_migrations')`)}catch{}}await c.end();}
