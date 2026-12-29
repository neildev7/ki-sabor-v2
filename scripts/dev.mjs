import fs from 'node:fs';
import caminho from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {root as raiz,ensureOpsEnv as prepararAmbienteLocal,command as executarComando,composeArgs as argumentosDoCompose,child,stopTree as encerrarArvoreDeProcessos,checkDocker as verificarDocker} from './dev-common.mjs';

let backend=null,frontend=null,closing=false;

function ensureDependencies(){
  const backendReady=fs.existsSync(caminho.join(raiz,'backend','node_modules','express'));
  const frontendReady=fs.existsSync(caminho.join(raiz,'frontend','node_modules','vite'));
  if(!backendReady){console.log('[dev] Instalando dependências do backend...');executarComando('npm',['ci'],{cwd:caminho.join(raiz,'backend')});}
  if(!frontendReady){console.log('[dev] Instalando dependências do frontend...');executarComando('npm',['ci'],{cwd:caminho.join(raiz,'frontend')});}
}

async function waitBackend(){
  const until=Date.now()+30000;
  while(Date.now()<until){
    try{const r=await fetch('http://127.0.0.1:3000/api/health/live');if(r.ok)return;}catch{}
    await sleep(500);
  }
  throw new Error('Backend não respondeu na porta 3000 em até 30 segundos.');
}

function fechar(codigo=0){
  if(closing)return;closing=true;
  encerrarArvoreDeProcessos(frontend);encerrarArvoreDeProcessos(backend);
  console.log('\n[dev] Frontend e backend encerrados. O MySQL local ficou preservado.');
  console.log('[dev] Para desligar o banco também: npm run dev:down');
  setTimeout(()=>process.exit(codigo),100).unref();
}

process.on('SIGINT',()=>fechar(0));
process.on('SIGTERM',()=>fechar(0));

try{
  const ops=prepararAmbienteLocal();
  verificarDocker();
  ensureDependencies();
  const shared={...process.env,...ops};

  console.log('[dev] Subindo MySQL local isolado...');
  executarComando('docker',argumentosDoCompose(['up','-d','mysql']),{env:shared});

  console.log('[dev] Preparando banco e migrations...');
  executarComando('docker',argumentosDoCompose(['--profile','admin','run','--rm','db-prepare']),{env:shared});
  try{
    executarComando('docker',argumentosDoCompose(['--profile','admin','run','--rm','migrate']),{env:shared});
  }finally{
    executarComando('docker',argumentosDoCompose(['run','--rm','--no-deps','db-restrict']),{env:shared});
  }

  console.log('[dev] Sincronizando cardápio e dados iniciais...');
  executarComando('docker',argumentosDoCompose(['--profile','admin','run','--rm','seed']),{env:shared});

  fs.mkdirSync(caminho.join(raiz,'dev-uploads'),{recursive:true});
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
    UPLOAD_DIR:caminho.join(raiz,'dev-uploads'),
  };

  console.log('[dev] Iniciando backend em http://127.0.0.1:3000 ...');
  backend=child('npm',['run','dev'],{cwd:caminho.join(raiz,'backend'),env:backendEnv});
  backend.on('exit',codigo=>{if(!closing){console.error(`[dev] Backend encerrou com código ${codigo}.`);fechar(codigo||1)}});
  await waitBackend();

  console.log('[dev] Iniciando frontend...');
  frontend=child('npm',['run','dev','--','--host','0.0.0.0'],{cwd:caminho.join(raiz,'frontend'),env:process.env});
  frontend.on('exit',codigo=>{if(!closing){console.error(`[dev] Frontend encerrou com código ${codigo}.`);fechar(codigo||1)}});

  console.log('\n============================================================');
  console.log(' Ki-Sabor DEV pronto');
  console.log(' Abra: http://localhost:5173');
  console.log(' Contas locais de teste em docs/RODAR_LOCALMENTE.md');
  console.log(' Ctrl+C encerra frontend e backend.');
  console.log('============================================================\n');
}catch(erro){
  console.error(`\n[dev] Falha: ${erro.message}`);
  console.error('[dev] Se você trocou as senhas do ops/.env depois de criar o banco local, rode: npm run dev:reset-db');
  fechar(erro.exitCode||1);
}
