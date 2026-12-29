function cleanName(x){return String(x||'').replace(/`/g,'').trim().toLowerCase()}

function interpretarDdlDaMigracao(sql) {
  const texto=String(sql||'');
  const operations=[];

  for(const m of texto.matchAll(/CREATE\s+TABLE\s+(IF\s+NOT\s+EXISTS\s+)?`?([a-zA-Z0-9_]+)`?\s*\(([\s\S]*?)\)\s*ENGINE\s*=\s*[a-zA-Z0-9_]+\s*;/gi)){
    const columns=[...m[3].matchAll(/(?:^|,)\s*`?([a-zA-Z0-9_]+)`?\s+(?:BIGINT|INT|TINYINT|VARCHAR|CHAR|TEXT|DATETIME|DECIMAL|ENUM|JSON)\b/gmi)].map(x=>cleanName(x[1]));
    const constraints=[...m[3].matchAll(/CONSTRAINT\s+`?([a-zA-Z0-9_]+)`?\s+FOREIGN\s+KEY\s*\([^)]*\)\s+REFERENCES\s+`?([a-zA-Z0-9_]+)`?/gi)].map(x=>({name:cleanName(x[1]),refTable:cleanName(x[2])}));
    operations.push({type:'CREATE_TABLE',table:cleanName(m[2]),ifNotExists:!!m[1],columns,constraints});
  }

  for(const m of texto.matchAll(/ALTER\s+TABLE\s+`?([a-zA-Z0-9_]+)`?([\s\S]*?);/gi)){
    const mesa=cleanName(m[1]),corpo=m[2];
    for(const a of corpo.matchAll(/ADD\s+(?:COLUMN\s+)?`?([a-zA-Z0-9_]+)`?\s+(?:BIGINT|INT|TINYINT|VARCHAR|CHAR|TEXT|DATETIME|DECIMAL|ENUM|JSON)\b/gi)){
      operations.push({type:'ADD_COLUMN',table: mesa,column:cleanName(a[1])});
    }
    for(const a of corpo.matchAll(/ADD\s+(UNIQUE\s+)?(?:KEY|INDEX)\s+`?([a-zA-Z0-9_]+)`?\s*\(/gi)){
      operations.push({type:'ADD_INDEX',table: mesa,index:cleanName(a[2]),unique:!!a[1]});
    }
    for(const a of corpo.matchAll(/ADD\s+CONSTRAINT\s+`?([a-zA-Z0-9_]+)`?\s+FOREIGN\s+KEY\s*\([^)]*\)\s+REFERENCES\s+`?([a-zA-Z0-9_]+)`?\s*\([^)]*\)/gi)){
      operations.push({type:'ADD_FOREIGN_KEY',table: mesa,constraint:cleanName(a[1]),refTable:cleanName(a[2])});
    }
    for(const a of corpo.matchAll(/MODIFY\s+(?:COLUMN\s+)?`?([a-zA-Z0-9_]+)`?\s+(?:BIGINT|INT|TINYINT|VARCHAR|CHAR|TEXT|DATETIME|DECIMAL|ENUM|JSON)\b[\s\S]*?(?=,\s*MODIFY\s+|$)/gi)){
      operations.push({type:'MODIFY_COLUMN',table: mesa,column:cleanName(a[1])});
    }
    const stripped=corpo
      .replace(/ADD\s+(?:COLUMN\s+)?`?[a-zA-Z0-9_]+`?\s+(?:BIGINT|INT|TINYINT|VARCHAR|CHAR|TEXT|DATETIME|DECIMAL|ENUM|JSON)\b[\s\S]*?(?=,\s*ADD\s+|$)/gi,'')
      .replace(/ADD\s+(?:UNIQUE\s+)?(?:KEY|INDEX)\s+`?[a-zA-Z0-9_]+`?\s*\([^)]*\)/gi,'')
      .replace(/ADD\s+CONSTRAINT\s+`?[a-zA-Z0-9_]+`?\s+FOREIGN\s+KEY\s*\([^)]*\)\s+REFERENCES\s+`?[a-zA-Z0-9_]+`?\s*\([^)]*\)/gi,'')
      .replace(/MODIFY\s+(?:COLUMN\s+)?`?[a-zA-Z0-9_]+`?\s+(?:BIGINT|INT|TINYINT|VARCHAR|CHAR|TEXT|DATETIME|DECIMAL|ENUM|JSON)\b[\s\S]*?(?=,\s*MODIFY\s+|$)/gi,'')
      .replace(/MODIFY\s+(?:COLUMN\s+)?`?[a-zA-Z0-9_]+`?\s+(?:BIGINT|INT|TINYINT|VARCHAR|CHAR|TEXT|DATETIME|DECIMAL|ENUM|JSON)\b[\s\S]*?(?=,\s*MODIFY\s+|$)/gi,'')
      .replace(/[\s,]+/g,'');
    if(stripped)throw new Error(`DDL ALTER não suportada pelo preflight em ${mesa}: ${stripped.slice(0,120)}`);
  }

  const unsupported=/\b(DROP\s+TABLE|CREATE\s+(?:UNIQUE\s+)?INDEX|DROP\s+INDEX|TRUNCATE\s+TABLE|RENAME\s+TABLE)\b/i.exec(texto);
  if(unsupported)throw new Error(`DDL não suportada pelo preflight: ${unsupported[1]}`);
  return operations;
}

export { interpretarDdlDaMigracao as parseMigrationDdl };

export function cloneSchema(esquema){
  const mesas=new Map();
  for(const [nome,valor] of esquema.tables||[]){
    mesas.set(cleanName(nome),{
      columns:new Set([...(valor.columns||[])].map(cleanName)),
      indexes:new Set([...(valor.indexes||[])].map(cleanName)),
      constraints:new Set([...(valor.constraints||[])].map(cleanName)),
    });
  }
  return {tables: mesas};
}

function verificarSequenciaDeMigracoes({schema: esquema,migrations: migracoes}) {
  const virtual=cloneSchema(esquema);
  for(const migracao of migracoes){
    const ops=interpretarDdlDaMigracao(migracao.sql);
    for(const operacao of ops){
      if(operacao.type==='CREATE_TABLE'){
        if(virtual.tables.has(operacao.table)){
          if(operacao.ifNotExists)continue;
          throw new Error(`${migracao.name}: tabela ${operacao.table} já existe antes da migration`);
        }
        for(const c of operacao.constraints||[]){if(c.refTable!==operacao.table&&!virtual.tables.has(c.refTable))throw new Error(`${migracao.name}: constraint ${c.name} referencia tabela ${c.refTable} inexistente`)}
        virtual.tables.set(operacao.table,{columns:new Set(operacao.columns),indexes:new Set(['primary']),constraints:new Set((operacao.constraints||[]).map(x=>x.name))});
      }else if(operacao.type==='ADD_COLUMN'){
        const mesa=virtual.tables.get(operacao.table);if(!mesa)throw new Error(`${migracao.name}: tabela ${operacao.table} não existe para ADD COLUMN`);
        if(mesa.columns.has(operacao.column))throw new Error(`${migracao.name}: coluna ${operacao.table}.${operacao.column} já existe antes da migration`);
        mesa.columns.add(operacao.column);
      }else if(operacao.type==='ADD_INDEX'){
        const mesa=virtual.tables.get(operacao.table);if(!mesa)throw new Error(`${migracao.name}: tabela ${operacao.table} não existe para ADD INDEX`);
        if(mesa.indexes.has(operacao.index))throw new Error(`${migracao.name}: índice ${operacao.table}.${operacao.index} já existe antes da migration`);
        mesa.indexes.add(operacao.index);
      }else if(operacao.type==='ADD_FOREIGN_KEY'){
        const mesa=virtual.tables.get(operacao.table);if(!mesa)throw new Error(`${migracao.name}: tabela ${operacao.table} não existe para ADD CONSTRAINT`);
        if(!virtual.tables.has(operacao.refTable))throw new Error(`${migracao.name}: constraint ${operacao.constraint} referencia tabela ${operacao.refTable} inexistente`);
        if(mesa.constraints.has(operacao.constraint))throw new Error(`${migracao.name}: constraint ${operacao.table}.${operacao.constraint} já existe antes da migration`);
        mesa.constraints.add(operacao.constraint);
      }else if(operacao.type==='MODIFY_COLUMN'){
        const mesa=virtual.tables.get(operacao.table);if(!mesa)throw new Error(`${migracao.name}: tabela ${operacao.table} não existe para MODIFY COLUMN`);
        if(!mesa.columns.has(operacao.column))throw new Error(`${migracao.name}: coluna ${operacao.table}.${operacao.column} não existe para MODIFY COLUMN`);
      }
    }
  }
  return virtual;
}

export { verificarSequenciaDeMigracoes as preflightMigrationSequence };
