import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import caminho from 'node:path';
import {fileURLToPath} from 'node:url';

const backendDir=caminho.resolve(caminho.dirname(fileURLToPath(import.meta.url)),'..');

test('checkers resolvem raiz de projeto de forma cross-platform',()=>{
  for(const nome of ['check-source.js','check-contracts.js']){
    const origem=fs.readFileSync(caminho.join(backendDir,'scripts',nome),'utf8');
    assert.match(origem,/fileURLToPath/);
    assert.doesNotMatch(origem,/new URL\([^\n]*import\.meta\.url\)\.pathname/);
  }
});


test('checker de contratos normaliza separadores recursivos do Windows',()=>{
  const origem=fs.readFileSync(caminho.join(backendDir,'scripts','check-contracts.js'),'utf8');
  assert.match(origem,/replace\(\/\\\\\/g,'\/'\)/);
  assert.match(origem,/rel==='services\/api\.js'/);
  assert.doesNotMatch(origem,/x!==['"]lib\/api\.js['"]/);
});
