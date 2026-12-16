import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../../',import.meta.url));
const read=(p)=>fs.readFileSync(path.join(root,p),'utf8');

test('npm run dev na raiz orquestra frontend e backend com banco local isolado',()=>{
  const pkg=JSON.parse(read('package.json'));
  assert.equal(pkg.scripts.dev,'node scripts/dev.mjs');
  const script=read('scripts/dev.mjs');
  assert.match(script,/APP_ORIGIN:'http:\/\/localhost:5173'/);
  assert.doesNotMatch(script+read('scripts/dev-common.mjs'),/ALLOW_LOCAL_TABLE_PICKER/);
  assert.doesNotMatch(read('backend/src/routes/public.js'),/\/table\/session\/local/);
  assert.match(read('backend/src/routes/public.js'),/beginVisit\(req\.body,env\)/);
  assert.match(script,/DB_HOST:'127\.0\.0\.1'/);
  assert.match(script,/Sincronizando cardápio e dados iniciais/);
  assert.match(script,/cwd:path\.join\(root,'backend'\)/);
  assert.match(script,/cwd:path\.join\(root,'frontend'\)/);
});

test('Vite encaminha API para backend local e compose dev expõe apenas loopback',()=>{
  const vite=read('frontend/vite.config.js');
  const compose=read('ops/compose.dev.yml');
  assert.match(vite,/['"]\/api['"]\s*:/);
  assert.match(vite,/target:\s*'http:\/\/127\.0\.0\.1:3000'/);
  assert.match(compose,/127\.0\.0\.1:\$\{DEV_MYSQL_PORT:-3307\}:3306/);
});
