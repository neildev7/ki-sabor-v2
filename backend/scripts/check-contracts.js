import fs from 'node:fs';import caminho from 'node:path';import {fileURLToPath} from 'node:url';
const raiz=fileURLToPath(new URL('../../',import.meta.url));
const routesDir=caminho.join(raiz,'backend/src/routes');
const prefixes={'auth.js':'/api/auth','public.js':'/api/public','kds.js':'/api/staff','pdv.js':'/api/staff/pdv','admin.js':'/api/staff/admin','dashboard.js':'/api/staff/dashboard','technical.js':'/api/staff/technical','operations.js':'/api/staff/operations','delivery.js':'/api/staff/delivery','freight.js':'/api/staff/freight','golive.js':'/api/staff/golive','customers.js':'/api/staff/customers','health.js':'/api/health'};
const routes=[];
for(const [arquivo,prefix] of Object.entries(prefixes)){const fonte=fs.readFileSync(caminho.join(routesDir,arquivo),'utf8');for(const m of fonte.matchAll(/r\.(?:get|post|put|patch|delete)\(\s*['"]([^'"]+)['"]/g))routes.push(prefix+m[1]);}
function segs(x){return x.replace(/\/$/,'').split('/').filter(Boolean)}
function compativel(usado,rota){const a=segs(usado),b=segs(rota);if(a.length!==b.length)return false;return a.every((x,i)=>x==='x'||b[i].startsWith(':')||x===b[i]);}
const usado=new Set();
function walk(diretorio){for(const d of fs.readdirSync(diretorio,{withFileTypes:true})){const p=caminho.join(diretorio,d.name),rel=caminho.relative(caminho.join(raiz,'frontend/src'),p).replace(/\\/g,'/');if(d.isDirectory()){walk(p);continue;}if(rel==='services/api.js')continue;if(/\.(js|jsx)$/.test(d.name)){const fonte=fs.readFileSync(p,'utf8');for(const m of fonte.matchAll(/\bapi\.(?:get|post|put|delete|request)\(\s*([`'"])([\s\S]*?)\1/g)){let q=m[2].replace(/\$\{[^}]+\}/g,'x').split('?')[0];if(q.startsWith('/'))usado.add('/api'+q);}for(const m of fonte.matchAll(/\/api\/[A-Za-z0-9_/${}.:-]+/g))usado.add(m[0].replace(/\$\{[^}]+\}/g,'x'));}}
}
walk(caminho.join(raiz,'frontend/src'));
const missing=[];for(const p of [...usado].sort())if(!routes.some(r=>compativel(p,r)))missing.push(p);
if(missing.length){console.error('Frontend usa rotas sem contrato Express correspondente:\n'+missing.join('\n'));process.exit(1);}console.log(`Auditoria dos contratos aprovada: ${usado.size} caminhos frontend cobertos por ${routes.length} rotas Express`);
