import {ensureOpsEnv as prepararAmbienteLocal,command as executarComando,composeArgs as argumentosDoCompose,checkDocker as verificarDocker} from './dev-common.mjs';
try{
  const ambiente={...process.env,...prepararAmbienteLocal()};
  verificarDocker();
  executarComando('docker',argumentosDoCompose(['down']),{env: ambiente});
  console.log('[dev] Banco/containers locais desligados sem apagar os dados.');
}catch(e){console.error(`[dev] ${e.message}`);process.exit(1)}
