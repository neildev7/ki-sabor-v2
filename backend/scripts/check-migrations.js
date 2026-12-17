import fs from 'node:fs';
import { preflightMigrationSequence } from '../src/core/migrationPreflight.js';

const dir=new URL('../../database/migrations/',import.meta.url);
const names=fs.readdirSync(dir).filter(x=>x.endsWith('.sql')).sort();
const migrations=names.map(name=>({name,sql:fs.readFileSync(new URL(name,dir),'utf8')}));
const tables=new Set(),constraints=new Set(),errors=[];

for(const {name,sql} of migrations){
  for(const m of sql.matchAll(/CREATE TABLE( IF NOT EXISTS)?\s+`?([a-zA-Z0-9_]+)`?\s*\(([^;]+?)\)\s*ENGINE/gs)){
    const [,ifNotExists,table,body]=m;
    if(tables.has(table)&&table!=='schema_migrations'&&!ifNotExists)errors.push(`${name}: tabela duplicada ${table}`);tables.add(table);
    const cols=[...body.matchAll(/^\s*`?([a-zA-Z0-9_]+)`?\s+(?:BIGINT|INT|TINYINT|VARCHAR|CHAR|TEXT|DATETIME|DECIMAL|ENUM|JSON)/gmi)].map(x=>x[1]);
    const dup=cols.filter((x,i)=>cols.indexOf(x)!==i);if(dup.length)errors.push(`${name}:${table}: coluna duplicada ${[...new Set(dup)].join(',')}`);
  }
  for(const m of sql.matchAll(/CONSTRAINT\s+([a-zA-Z0-9_]+)/g)){if(constraints.has(m[1]))errors.push(`${name}: constraint duplicada ${m[1]}`);constraints.add(m[1]);}
  for(const m of sql.matchAll(/REFERENCES\s+`?([a-zA-Z0-9_]+)`?/g))if(!tables.has(m[1]))errors.push(`${name}: FK referencia tabela ainda inexistente ${m[1]}`);
}

try{
  preflightMigrationSequence({schema:{tables:new Map()},migrations});
}catch(e){errors.push(`preflight estrutural: ${e.message}`)}
if(errors.length){console.error(errors.join('\n'));process.exit(1)}
console.log(`Migration audit OK: ${tables.size} tables, ${constraints.size} constraints`);
