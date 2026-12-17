import 'dotenv/config';
import fs from 'node:fs';
import { loadEnv as carregarAmbiente } from '../src/config/env.js';
import { sha256 } from '../src/core/security.js';
const caminhoManifesto=process.argv[2];
if(!caminhoManifesto)throw new Error('Informe o manifest.json do backup ou use - para ler da entrada padrão.');
const manifesto=JSON.parse(fs.readFileSync(caminhoManifesto==='-'?0:caminhoManifesto,'utf8'));
const ambiente=carregarAmbiente();
const configured=[ambiente.dataKey,ambiente.previousDataKey].filter(Boolean).map(k=>sha256(k).slice(0,24));
const missing=(manifesto.requiredKeyFingerprints||[]).filter(x=>!configured.includes(x));
if(missing.length){console.error(`Backup exige chave(s) não configurada(s): ${missing.join(', ')}`);process.exit(2)}
console.log('Chaves compatíveis com o backup.');
