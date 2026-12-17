import {ensureOpsEnv as prepararAmbienteLocal,command as executarComando,composeArgs as argumentosDoCompose,checkDocker as verificarDocker,projectName as nomeDoProjeto} from './dev-common.mjs';
try{
  const ambiente={...process.env,...prepararAmbienteLocal()};
  verificarDocker();
  executarComando('docker',argumentosDoCompose(['down','-v']),{env: ambiente});
  console.log(`[dev] Banco local do projeto ${nomeDoProjeto} apagado. No próximo npm run dev ele será recriado e populado.`);
}catch(e){console.error(`[dev] ${e.message}`);process.exit(1)}
