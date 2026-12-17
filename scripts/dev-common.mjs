import fs from 'node:fs';
import caminho from 'node:path';
import crypto from 'node:crypto';
import {spawn, spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const raiz=caminho.resolve(caminho.dirname(fileURLToPath(import.meta.url)),'..');
export { raiz as root };
export const opsEnvPath=caminho.join(raiz,'ops','.env');
export const composeBase=caminho.join(raiz,'ops','compose.yml');
export const composeDev=caminho.join(raiz,'ops','compose.dev.yml');
const nomeDoProjeto=String(process.env.KS_DEV_PROJECT||'kisabor_local_dev').trim()||'kisabor_local_dev';
export { nomeDoProjeto as projectName };

export function parseEnv(texto){
  const saida={};
  for(const bruto of String(texto).split(/\r?\n/)){
    const linha=bruto.trim();
    if(!linha||linha.startsWith('#')) continue;
    const i=linha.indexOf('=');
    if(i<1) continue;
    const chave=linha.slice(0,i).trim();
    let valor=linha.slice(i+1).trim();
    if((valor.startsWith('"')&&valor.endsWith('"'))||(valor.startsWith("'")&&valor.endsWith("'"))) valor=valor.slice(1,-1);
    saida[chave]=valor;
  }
  return saida;
}

function randomHex(bytes){return crypto.randomBytes(bytes).toString('hex')}
function randomKey(){return crypto.randomBytes(32).toString('base64')}

function prepararAmbienteLocal() {
  if(!fs.existsSync(opsEnvPath)){
    const corpo=`# Gerado automaticamente para desenvolvimento local. Não versionar.\nDEPLOY_DOMAIN=pedido.kisabor.test\nAPP_ORIGIN=https://pedido.kisabor.test\nCADDY_CONFIG=Caddyfile.local\nSYNC_PHOTO_MENU=1\nDEMO_OPERATION_READY=1\nDEV_MYSQL_PORT=3307\n\nMYSQL_ROOT_PASSWORD=${randomHex(24)}\nMYSQL_APP_PASSWORD=${randomHex(24)}\nMYSQL_MIGRATOR_PASSWORD=${randomHex(24)}\nSESSION_SECRET=${randomHex(48)}\nDATA_ENCRYPTION_KEY=${randomKey()}\nDATA_ENCRYPTION_KEY_PREVIOUS=\n\nGOOGLE_ROUTES_API_KEY=\nPRIVACY_CONTACT=\nINITIAL_MANAGER_CODE=gerente\nINITIAL_MANAGER_PIN=123456\nINITIAL_MANAGER_NAME=Gerente Local\nHTTP_PORT=80\nHTTPS_PORT=443\nBACKUP_RETENTION_DAYS=14\n`;
    fs.writeFileSync(opsEnvPath,corpo,{mode:0o600});
    console.log('[dev] ops/.env local criado automaticamente.');
  }
  const ambiente=parseEnv(fs.readFileSync(opsEnvPath,'utf8'));
  if(!ambiente.DEPLOY_DOMAIN?.endsWith('.test')||ambiente.APP_ORIGIN!=='https://'+ambiente.DEPLOY_DOMAIN){
    throw new Error('Para rodar o ambiente local, use uma configuração .test separada da produção.');
  }
  if(ambiente.DEMO_SEED_USERS!=='0'){
    const demoUsers={
      INITIAL_MANAGER_CODE:'gerente',INITIAL_MANAGER_PIN:'123456',INITIAL_MANAGER_NAME:'Gerente Local',
      INITIAL_WAITER_CODE:'garcom',INITIAL_WAITER_PIN:'123456',INITIAL_WAITER_NAME:'Garçom Local',
      INITIAL_CASHIER_CODE:'caixa',INITIAL_CASHIER_PIN:'123456',INITIAL_CASHIER_NAME:'Caixa Local',
      INITIAL_KITCHEN_CODE:'cozinha',INITIAL_KITCHEN_PIN:'123456',INITIAL_KITCHEN_NAME:'Cozinha Local',
      INITIAL_PIZZAIOLO_CODE:'pizzaiolo',INITIAL_PIZZAIOLO_PIN:'123456',INITIAL_PIZZAIOLO_NAME:'Pizzaiolo Local',
      INITIAL_BAR_CODE:'bar',INITIAL_BAR_PIN:'123456',INITIAL_BAR_NAME:'Bar Local',
      INITIAL_EXPEDITION_CODE:'expedicao',INITIAL_EXPEDITION_PIN:'123456',INITIAL_EXPEDITION_NAME:'Expedição Local',
      INITIAL_COURIER_CODE:'motoboy',INITIAL_COURIER_PIN:'123456',INITIAL_COURIER_NAME:'Motoboy Local',
    };
    for(const [chave,valor] of Object.entries(demoUsers))if(!ambiente[chave])ambiente[chave]=valor;
  }
  ambiente.SYNC_PHOTO_MENU='1';
  ambiente.DEMO_OPERATION_READY='1';
  ambiente.DEV_MYSQL_PORT=String(process.env.KS_DEV_MYSQL_PORT||ambiente.DEV_MYSQL_PORT||'3307');
  return ambiente;
}

export { prepararAmbienteLocal as ensureOpsEnv };

function invocation(nome,argumentos){
  if(nome!=='npm'||process.platform!=='win32')return [nome,argumentos];
  const cli=caminho.join(caminho.dirname(process.execPath),'node_modules','npm','bin','npm-cli.js');
  if(!fs.existsSync(cli))throw new Error('Reinstale o npm junto com o Node.js 24.');
  return [process.execPath,[cli,...argumentos]];
}

function executarComando(
  nome,
  argumentos,
  {cwd=raiz,env: ambiente=process.env,stdio='inherit',check=true}={}
) {
  const [exe,argv]=invocation(nome,argumentos);
  const r=spawnSync(exe,argv,{cwd,env: ambiente,stdio,shell:false});
  if(check && (r.error||r.status!==0)){
    const erro=r.error||new Error(`${nome} terminou com código ${r.status}`);
    erro.exitCode=r.status||1;
    throw erro;
  }
  return r;
}

export { executarComando as command };

function argumentosDoCompose(extra=[]) {
  return ['compose','--env-file',opsEnvPath,'-p',nomeDoProjeto,'-f',composeBase,'-f',composeDev,...extra];
}

export { argumentosDoCompose as composeArgs };

export function child(nome,argumentos,{cwd=raiz,env: ambiente=process.env}={}){
  const [exe,argv]=invocation(nome,argumentos);
  return spawn(exe,argv,{cwd,env: ambiente,stdio:'inherit',shell:false});
}

function encerrarArvoreDeProcessos(proc) {
  if(!proc?.pid) return;
  if(process.platform==='win32') spawnSync('taskkill',['/PID',String(proc.pid),'/T','/F'],{stdio:'ignore'});
  else proc.kill('SIGTERM');
}

export { encerrarArvoreDeProcessos as stopTree };

function verificarDocker() {
  const r=spawnSync('docker',['info'],{stdio:'ignore'});
  if(r.status!==0) throw new Error('Docker Desktop não está rodando. Abra o Docker Desktop e tente novamente.');
}

export { verificarDocker as checkDocker };
