import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
const routesDir=path.join(root,'backend/src/routes');
const prefixes={'auth.js':'/api/auth','public.js':'/api/public','kds.js':'/api/staff','pdv.js':'/api/staff/pdv','admin.js':'/api/staff/admin','dashboard.js':'/api/staff/dashboard','operations.js':'/api/staff/operations','delivery.js':'/api/staff/delivery','golive.js':'/api/staff/golive','customers.js':'/api/staff/customers','health.js':'/api/health'};
const routes=[];
for(const [file,prefix] of Object.entries(prefixes)){const src=fs.readFileSync(path.join(routesDir,file),'utf8');for(const m of src.matchAll(/r\.(?:get|post|put|patch|delete)\(\s*['"]([^'"]+)['"]/g))routes.push(prefix+m[1]);}
function segs(x){return x.replace(/\/$/,'').split('/').filter(Boolean)}
function compatible(used,route){const a=segs(used),b=segs(route);if(a.length!==b.length)return false;return a.every((x,i)=>x==='x'||b[i].startsWith(':')||x===b[i]);}
const used=new Set();
function walk(dir){for(const d of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,d.name),rel=path.relative(path.join(root,'frontend/src'),p).replace(/\\/g,'/');if(d.isDirectory()){walk(p);continue;}if(rel==='services/api.js')continue;if(/\.(js|jsx)$/.test(d.name)){const src=fs.readFileSync(p,'utf8');for(const m of src.matchAll(/\bapi\.(?:get|post|put|delete|request)\(\s*([`'"])([\s\S]*?)\1/g)){let q=m[2].replace(/\$\{[^}]+\}/g,'x').split('?')[0];if(q.startsWith('/'))used.add('/api'+q);}for(const m of src.matchAll(/\/api\/[A-Za-z0-9_/${}.:-]+/g))used.add(m[0].replace(/\$\{[^}]+\}/g,'x'));}}
}
walk(path.join(root,'frontend/src'));
const missing=[];for(const p of [...used].sort())if(!routes.some(r=>compatible(p,r)))missing.push(p);
if(missing.length){console.error('Frontend usa rotas sem contrato Express correspondente:\n'+missing.join('\n'));process.exit(1);}console.log(`Contract audit OK: ${used.size} caminhos frontend cobertos por ${routes.length} rotas Express`);
