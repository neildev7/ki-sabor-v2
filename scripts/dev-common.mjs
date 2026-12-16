import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {spawn, spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

export const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const opsEnvPath=path.join(root,'ops','.env');
export const composeBase=path.join(root,'ops','compose.yml');
export const composeDev=path.join(root,'ops','compose.dev.yml');
export const projectName=String(process.env.KS_DEV_PROJECT||'kisabor_local_dev').trim()||'kisabor_local_dev';

export function parseEnv(text){
  const out={};
  for(const raw of String(text).split(/\r?\n/)){
    const line=raw.trim();
    if(!line||line.startsWith('#')) continue;
    const i=line.indexOf('=');
    if(i<1) continue;
    const key=line.slice(0,i).trim();
    let value=line.slice(i+1).trim();
    if((value.startsWith('"')&&value.endsWith('"'))||(value.startsWith("'")&&value.endsWith("'"))) value=value.slice(1,-1);
    out[key]=value;
  }
  return out;
}

function randomHex(bytes){return crypto.randomBytes(bytes).toString('hex')}
function randomKey(){return crypto.randomBytes(32).toString('base64')}

export function ensureOpsEnv(){
  if(!fs.existsSync(opsEnvPath)){
    const body=`# Gerado automaticamente para desenvolvimento local. Não versionar.\nDEPLOY_DOMAIN=pedido.kisabor.test\nAPP_ORIGIN=https://pedido.kisabor.test\nCADDY_CONFIG=Caddyfile.local\nSYNC_PHOTO_MENU=1\nDEMO_OPERATION_READY=1\nDEV_MYSQL_PORT=3307\n\nMYSQL_ROOT_PASSWORD=${randomHex(24)}\nMYSQL_APP_PASSWORD=${randomHex(24)}\nMYSQL_MIGRATOR_PASSWORD=${randomHex(24)}\nSESSION_SECRET=${randomHex(48)}\nDATA_ENCRYPTION_KEY=${randomKey()}\nDATA_ENCRYPTION_KEY_PREVIOUS=\n\nGOOGLE_ROUTES_API_KEY=\nPRIVACY_CONTACT=\nINITIAL_MANAGER_CODE=gerente\nINITIAL_MANAGER_PIN=123456\nINITIAL_MANAGER_NAME=Gerente Local\nHTTP_PORT=80\nHTTPS_PORT=443\nBACKUP_RETENTION_DAYS=14\n`;
    fs.writeFileSync(opsEnvPath,body,{mode:0o600});
    console.log('[dev] ops/.env local criado automaticamente.');
  }
  const env=parseEnv(fs.readFileSync(opsEnvPath,'utf8'));
  if(!env.DEPLOY_DOMAIN?.endsWith('.test')||env.APP_ORIGIN!=='https://'+env.DEPLOY_DOMAIN){
    throw new Error('Para rodar o ambiente local, use uma configuração .test separada da produção.');
  }
  if(env.DEMO_SEED_USERS!=='0'){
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
    for(const [key,value] of Object.entries(demoUsers))if(!env[key])env[key]=value;
  }
  env.SYNC_PHOTO_MENU='1';
  env.DEMO_OPERATION_READY='1';
  env.DEV_MYSQL_PORT=String(process.env.KS_DEV_MYSQL_PORT||env.DEV_MYSQL_PORT||'3307');
  return env;
}

function invocation(name,args){
  if(name!=='npm'||process.platform!=='win32')return [name,args];
  const cli=path.join(path.dirname(process.execPath),'node_modules','npm','bin','npm-cli.js');
  if(!fs.existsSync(cli))throw new Error('Reinstale o npm junto com o Node.js 24.');
  return [process.execPath,[cli,...args]];
}

export function command(name,args,{cwd=root,env=process.env,stdio='inherit',check=true}={}){
  const [exe,argv]=invocation(name,args);
  const r=spawnSync(exe,argv,{cwd,env,stdio,shell:false});
  if(check && (r.error||r.status!==0)){
    const error=r.error||new Error(`${name} terminou com código ${r.status}`);
    error.exitCode=r.status||1;
    throw error;
  }
  return r;
}

export function composeArgs(extra=[]){
  return ['compose','--env-file',opsEnvPath,'-p',projectName,'-f',composeBase,'-f',composeDev,...extra];
}

export function child(name,args,{cwd=root,env=process.env}={}){
  const [exe,argv]=invocation(name,args);
  return spawn(exe,argv,{cwd,env,stdio:'inherit',shell:false});
}

export function stopTree(proc){
  if(!proc?.pid) return;
  if(process.platform==='win32') spawnSync('taskkill',['/PID',String(proc.pid),'/T','/F'],{stdio:'ignore'});
  else proc.kill('SIGTERM');
}

export function checkDocker(){
  const r=spawnSync('docker',['info'],{stdio:'ignore'});
  if(r.status!==0) throw new Error('Docker Desktop não está rodando. Abra o Docker Desktop e tente novamente.');
}
