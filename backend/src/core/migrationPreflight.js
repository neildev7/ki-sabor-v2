function cleanName(x){return String(x||'').replace(/`/g,'').trim().toLowerCase()}

export function parseMigrationDdl(sql){
  const text=String(sql||'');
  const operations=[];

  for(const m of text.matchAll(/CREATE\s+TABLE\s+(IF\s+NOT\s+EXISTS\s+)?`?([a-zA-Z0-9_]+)`?\s*\(([\s\S]*?)\)\s*ENGINE\s*=\s*[a-zA-Z0-9_]+\s*;/gi)){
    const columns=[...m[3].matchAll(/(?:^|,)\s*`?([a-zA-Z0-9_]+)`?\s+(?:BIGINT|INT|TINYINT|VARCHAR|CHAR|TEXT|DATETIME|DECIMAL|ENUM|JSON)\b/gmi)].map(x=>cleanName(x[1]));
    const constraints=[...m[3].matchAll(/CONSTRAINT\s+`?([a-zA-Z0-9_]+)`?\s+FOREIGN\s+KEY\s*\([^)]*\)\s+REFERENCES\s+`?([a-zA-Z0-9_]+)`?/gi)].map(x=>({name:cleanName(x[1]),refTable:cleanName(x[2])}));
    operations.push({type:'CREATE_TABLE',table:cleanName(m[2]),ifNotExists:!!m[1],columns,constraints});
  }

  for(const m of text.matchAll(/ALTER\s+TABLE\s+`?([a-zA-Z0-9_]+)`?([\s\S]*?);/gi)){
    const table=cleanName(m[1]),body=m[2];
    for(const a of body.matchAll(/ADD\s+(?:COLUMN\s+)?`?([a-zA-Z0-9_]+)`?\s+(?:BIGINT|INT|TINYINT|VARCHAR|CHAR|TEXT|DATETIME|DECIMAL|ENUM|JSON)\b/gi)){
      operations.push({type:'ADD_COLUMN',table,column:cleanName(a[1])});
    }
    for(const a of body.matchAll(/ADD\s+(UNIQUE\s+)?(?:KEY|INDEX)\s+`?([a-zA-Z0-9_]+)`?\s*\(/gi)){
      operations.push({type:'ADD_INDEX',table,index:cleanName(a[2]),unique:!!a[1]});
    }
    for(const a of body.matchAll(/ADD\s+CONSTRAINT\s+`?([a-zA-Z0-9_]+)`?\s+FOREIGN\s+KEY\s*\([^)]*\)\s+REFERENCES\s+`?([a-zA-Z0-9_]+)`?\s*\([^)]*\)/gi)){
      operations.push({type:'ADD_FOREIGN_KEY',table,constraint:cleanName(a[1]),refTable:cleanName(a[2])});
    }
    for(const a of body.matchAll(/MODIFY\s+(?:COLUMN\s+)?`?([a-zA-Z0-9_]+)`?\s+(?:BIGINT|INT|TINYINT|VARCHAR|CHAR|TEXT|DATETIME|DECIMAL|ENUM|JSON)\b[\s\S]*?(?=,\s*MODIFY\s+|$)/gi)){
      operations.push({type:'MODIFY_COLUMN',table,column:cleanName(a[1])});
    }
    const stripped=body
      .replace(/ADD\s+(?:COLUMN\s+)?`?[a-zA-Z0-9_]+`?\s+(?:BIGINT|INT|TINYINT|VARCHAR|CHAR|TEXT|DATETIME|DECIMAL|ENUM|JSON)\b[\s\S]*?(?=,\s*ADD\s+|$)/gi,'')
      .replace(/ADD\s+(?:UNIQUE\s+)?(?:KEY|INDEX)\s+`?[a-zA-Z0-9_]+`?\s*\([^)]*\)/gi,'')
      .replace(/ADD\s+CONSTRAINT\s+`?[a-zA-Z0-9_]+`?\s+FOREIGN\s+KEY\s*\([^)]*\)\s+REFERENCES\s+`?[a-zA-Z0-9_]+`?\s*\([^)]*\)/gi,'')
      .replace(/MODIFY\s+(?:COLUMN\s+)?`?[a-zA-Z0-9_]+`?\s+(?:BIGINT|INT|TINYINT|VARCHAR|CHAR|TEXT|DATETIME|DECIMAL|ENUM|JSON)\b[\s\S]*?(?=,\s*MODIFY\s+|$)/gi,'')
      .replace(/[\s,]+/g,'');
    if(stripped)throw new Error(`DDL ALTER não suportada pelo preflight em ${table}: ${stripped.slice(0,120)}`);
  }

  const unsupported=/\b(DROP\s+TABLE|CREATE\s+(?:UNIQUE\s+)?INDEX|DROP\s+INDEX|TRUNCATE\s+TABLE|RENAME\s+TABLE)\b/i.exec(text);
  if(unsupported)throw new Error(`DDL não suportada pelo preflight: ${unsupported[1]}`);
  return operations;
}

export function cloneSchema(schema){
  const tables=new Map();
  for(const [name,value] of schema.tables||[]){
    tables.set(cleanName(name),{
      columns:new Set([...(value.columns||[])].map(cleanName)),
      indexes:new Set([...(value.indexes||[])].map(cleanName)),
      constraints:new Set([...(value.constraints||[])].map(cleanName)),
    });
  }
  return {tables};
}

export function preflightMigrationSequence({schema,migrations}){
  const virtual=cloneSchema(schema);
  for(const migration of migrations){
    const ops=parseMigrationDdl(migration.sql);
    for(const op of ops){
      if(op.type==='CREATE_TABLE'){
        if(virtual.tables.has(op.table)){
          if(op.ifNotExists)continue;
          throw new Error(`${migration.name}: tabela ${op.table} já existe antes da migration`);
        }
        for(const c of op.constraints||[]){if(c.refTable!==op.table&&!virtual.tables.has(c.refTable))throw new Error(`${migration.name}: constraint ${c.name} referencia tabela ${c.refTable} inexistente`)}
        virtual.tables.set(op.table,{columns:new Set(op.columns),indexes:new Set(['primary']),constraints:new Set((op.constraints||[]).map(x=>x.name))});
      }else if(op.type==='ADD_COLUMN'){
        const table=virtual.tables.get(op.table);if(!table)throw new Error(`${migration.name}: tabela ${op.table} não existe para ADD COLUMN`);
        if(table.columns.has(op.column))throw new Error(`${migration.name}: coluna ${op.table}.${op.column} já existe antes da migration`);
        table.columns.add(op.column);
      }else if(op.type==='ADD_INDEX'){
        const table=virtual.tables.get(op.table);if(!table)throw new Error(`${migration.name}: tabela ${op.table} não existe para ADD INDEX`);
        if(table.indexes.has(op.index))throw new Error(`${migration.name}: índice ${op.table}.${op.index} já existe antes da migration`);
        table.indexes.add(op.index);
      }else if(op.type==='ADD_FOREIGN_KEY'){
        const table=virtual.tables.get(op.table);if(!table)throw new Error(`${migration.name}: tabela ${op.table} não existe para ADD CONSTRAINT`);
        if(!virtual.tables.has(op.refTable))throw new Error(`${migration.name}: constraint ${op.constraint} referencia tabela ${op.refTable} inexistente`);
        if(table.constraints.has(op.constraint))throw new Error(`${migration.name}: constraint ${op.table}.${op.constraint} já existe antes da migration`);
        table.constraints.add(op.constraint);
      }else if(op.type==='MODIFY_COLUMN'){
        const table=virtual.tables.get(op.table);if(!table)throw new Error(`${migration.name}: tabela ${op.table} não existe para MODIFY COLUMN`);
        if(!table.columns.has(op.column))throw new Error(`${migration.name}: coluna ${op.table}.${op.column} não existe para MODIFY COLUMN`);
      }
    }
  }
  return virtual;
}
