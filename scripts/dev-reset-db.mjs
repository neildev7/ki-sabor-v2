import {ensureOpsEnv,command,composeArgs,checkDocker,projectName} from './dev-common.mjs';
try{
  const env={...process.env,...ensureOpsEnv()};
  checkDocker();
  command('docker',composeArgs(['down','-v']),{env});
  console.log(`[dev] Banco local do projeto ${projectName} apagado. No próximo npm run dev ele será recriado e populado.`);
}catch(e){console.error(`[dev] ${e.message}`);process.exit(1)}
