import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const backendDir=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');

test('checkers resolvem raiz de projeto de forma cross-platform',()=>{
  for(const name of ['check-source.js','check-contracts.js']){
    const source=fs.readFileSync(path.join(backendDir,'scripts',name),'utf8');
    assert.match(source,/fileURLToPath/);
    assert.doesNotMatch(source,/new URL\([^\n]*import\.meta\.url\)\.pathname/);
  }
});


test('checker de contratos normaliza separadores recursivos do Windows',()=>{
  const source=fs.readFileSync(path.join(backendDir,'scripts','check-contracts.js'),'utf8');
  assert.match(source,/replace\(\/\\\\\/g,'\/'\)/);
  assert.match(source,/rel==='services\/api\.js'/);
  assert.doesNotMatch(source,/x!==['"]lib\/api\.js['"]/);
});
