import 'dotenv/config';
import fs from 'node:fs';
import { loadEnv } from '../src/config/env.js';
import { sha256 } from '../src/core/security.js';
const manifestPath=process.argv[2];if(!manifestPath)throw new Error('Informe o manifest.json do backup.');
const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
const env=loadEnv();
const configured=[env.dataKey,env.previousDataKey].filter(Boolean).map(k=>sha256(k).slice(0,24));
const missing=(manifest.requiredKeyFingerprints||[]).filter(x=>!configured.includes(x));
if(missing.length){console.error(`Backup exige chave(s) não configurada(s): ${missing.join(', ')}`);process.exit(2)}
console.log('Chaves compatíveis com o backup.');
