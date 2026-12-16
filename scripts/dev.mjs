import fs from 'node:fs';
import path from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {root,ensureOpsEnv,command,composeArgs,child,stopTree,checkDocker} from './dev-common.mjs';

let backend=null,frontend=null,closing=false;

function ensureDependencies(){
  const backendReady=fs.existsSync(path.join(root,'backend','node_modules','express'));
  const frontendReady=fs.existsSync(path.join(root,'frontend','node_modules','vite'));
  if(!backendReady){console.log('[dev] Instalando dependências do backend...');command('npm',['ci'],{cwd:path.join(root,'backend')});}
  if(!frontendReady){console.log('[dev] Instalando dependências do frontend...');command('npm',['ci'],{cwd:path.join(root,'frontend')});}
}

async function waitBackend(){
  const until=Date.now()+30000;
  while(Date.now()<until){
    try{const r=await fetch('http://127.0.0.1:3000/api/health/live');if(r.ok)return;}catch{}
    await sleep(500);
  }
  throw new Error('Backend não respondeu na porta 3000 em até 30 segundos.');
}

function close(code=0){
  if(closing)return;closing=true;
  stopTree(frontend);stopTree(backend);
  console.log('\n[dev] Frontend e backend encerrados. O MySQL local ficou preservado.');
  console.log('[dev] Para desligar o banco também: npm run dev:down');
  setTimeout(()=>process.exit(code),100).unref();
}

process.on('SIGINT',()=>close(0));
process.on('SIGTERM',()=>close(0));

try{
  const ops=ensureOpsEnv();
  checkDocker();
  ensureDependencies();
  const shared={...process.env,...ops};

  console.log('[dev] Subindo MySQL local isolado...');
  command('docker',composeArgs(['up','-d','mysql']),{env:shared});

  console.log('[dev] Preparando banco e migrations...');
  command('docker',composeArgs(['--profile','admin','run','--rm','db-prepare']),{env:shared});
  try{
    command('docker',composeArgs(['--profile','admin','run','--rm','migrate']),{env:shared});
  }finally{
    command('docker',composeArgs(['run','--rm','--no-deps','db-restrict']),{env:shared});
  }

  console.log('[dev] Sincronizando cardápio e dados iniciais...');
  command('docker',composeArgs(['--profile','admin','run','--rm','seed']),{env:shared});

  fs.mkdirSync(path.join(root,'dev-uploads'),{recursive:true});
  const backendEnv={
    ...shared,
    NODE_ENV:'development',
    PORT:'3000',
    APP_ORIGIN:'http://localhost:5173',
    DEPLOY_DOMAIN:'',
    DB_HOST:'127.0.0.1',
    DB_PORT:String(ops.DEV_MYSQL_PORT||'3307'),
    DB_NAME:'ki_sabor',
    DB_USER:'ki_sabor_app',
    DB_PASSWORD:ops.MYSQL_APP_PASSWORD,
    TRUST_PROXY:'0',
    SYNC_PHOTO_MENU:'1',
    UPLOAD_DIR:path.join(root,'dev-uploads'),
  };

  console.log('[dev] Iniciando backend em http://127.0.0.1:3000 ...');
  backend=child('npm',['run','dev'],{cwd:path.join(root,'backend'),env:backendEnv});
  backend.on('exit',code=>{if(!closing){console.error(`[dev] Backend encerrou com código ${code}.`);close(code||1)}});
  await waitBackend();

  console.log('[dev] Iniciando frontend...');
  frontend=child('npm',['run','dev'],{cwd:path.join(root,'frontend'),env:process.env});
  frontend.on('exit',code=>{if(!closing){console.error(`[dev] Frontend encerrou com código ${code}.`);close(code||1)}});

  console.log('\n============================================================');
  console.log(' Ki-Sabor DEV pronto');
  console.log(' Abra: http://localhost:5173');
  console.log(' Contas locais de teste em docs/RODAR_LOCALMENTE.md');
  console.log(' Ctrl+C encerra frontend e backend.');
  console.log('============================================================\n');
}catch(error){
  console.error(`\n[dev] Falha: ${error.message}`);
  console.error('[dev] Se você trocou as senhas do ops/.env depois de criar o banco local, rode: npm run dev:reset-db');
  close(error.exitCode||1);
}
