import fs from 'node:fs';
import { preflightMigrationSequence as verificarSequenciaDeMigracoes } from '../src/core/migrationPreflight.js';

const diretorio=new URL('../../database/migrations/',import.meta.url);
const nomes=fs.readdirSync(diretorio).filter(x=>x.endsWith('.sql')).sort();
const migracoes=nomes.map(nome=>({name: nome,sql:fs.readFileSync(new URL(nome,diretorio),'utf8')}));
const tabelas=new Set(),constraints=new Set(),erros=[];

for(const {name: nome,sql} of migracoes){
  for(const m of sql.matchAll(/CREATE TABLE( IF NOT EXISTS)?\s+`?([a-zA-Z0-9_]+)`?\s*\(([^;]+?)\)\s*ENGINE/gs)){
    const [,ifNotExists,mesa,corpo]=m;
    if(tabelas.has(mesa)&&mesa!=='schema_migrations'&&!ifNotExists)erros.push(`${nome}: tabela duplicada ${mesa}`);tabelas.add(mesa);
    const cols=[...corpo.matchAll(/^\s*`?([a-zA-Z0-9_]+)`?\s+(?:BIGINT|INT|TINYINT|VARCHAR|CHAR|TEXT|DATETIME|DECIMAL|ENUM|JSON)/gmi)].map(x=>x[1]);
    const dup=cols.filter((x,i)=>cols.indexOf(x)!==i);if(dup.length)erros.push(`${nome}:${mesa}: coluna duplicada ${[...new Set(dup)].join(',')}`);
  }
  for(const m of sql.matchAll(/CONSTRAINT\s+([a-zA-Z0-9_]+)/g)){if(constraints.has(m[1]))erros.push(`${nome}: constraint duplicada ${m[1]}`);constraints.add(m[1]);}
  for(const m of sql.matchAll(/REFERENCES\s+`?([a-zA-Z0-9_]+)`?/g))if(!tabelas.has(m[1]))erros.push(`${nome}: FK referencia tabela ainda inexistente ${m[1]}`);
}

try{
  verificarSequenciaDeMigracoes({schema:{tables:new Map()},migrations: migracoes});
}catch(e){erros.push(`preflight estrutural: ${e.message}`)}
if(erros.length){console.error(erros.join('\n'));process.exit(1)}
console.log(`Auditoria das migrações aprovada: ${tabelas.size} tabelas, ${constraints.size} restrições`);
