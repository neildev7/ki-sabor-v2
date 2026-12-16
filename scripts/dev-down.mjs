import {ensureOpsEnv,command,composeArgs,checkDocker} from './dev-common.mjs';
try{
  const env={...process.env,...ensureOpsEnv()};
  checkDocker();
  command('docker',composeArgs(['down']),{env});
  console.log('[dev] Banco/containers locais desligados sem apagar os dados.');
}catch(e){console.error(`[dev] ${e.message}`);process.exit(1)}
