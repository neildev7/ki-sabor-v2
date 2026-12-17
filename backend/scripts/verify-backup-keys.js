import 'dotenv/config';
import fs from 'node:fs';
import { loadEnv as carregarAmbiente } from '../src/config/env.js';
import { sha256 } from '../src/core/security.js';
const manifestPath=process.argv[2];if(!manifestPath)throw new Error('Informe o manifest.json do backup.');
const manifesto=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
const ambiente=carregarAmbiente();
const configured=[ambiente.dataKey,ambiente.previousDataKey].filter(Boolean).map(k=>sha256(k).slice(0,24));
const missing=(manifesto.requiredKeyFingerprints||[]).filter(x=>!configured.includes(x));
if(missing.length){console.error(`Backup exige chave(s) não configurada(s): ${missing.join(', ')}`);process.exit(2)}
console.log('Chaves compatíveis com o backup.');
