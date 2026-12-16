import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const read=(s)=>fs.readFileSync(path.join(root,s),'utf8');

test('simulação de motoboys é isolada do backend e visivelmente fictícia',()=>{
 const demo=read('frontend/src/pages/SimulacaoEntregas/index.jsx');
 const css=read('frontend/src/pages/SimulacaoEntregas/SimulacaoEntregas.css');
 const app=read('frontend/src/App.jsx');
 assert.match(demo,/AMBIENTE DE DEMONSTRAÇÃO/);
 assert.match(demo,/Nenhuma localização real/);
 assert.match(demo,/openstreetmap\.org\/export\/embed\.html/);
 assert.doesNotMatch(demo,/api\.(?:post|get|put|delete)\(/);
 assert.doesNotMatch(demo,/navigator\.geolocation/);
 assert.doesNotMatch(demo,/style\s*=\s*\{\{/);
 assert.match(css,/@keyframes ks-m01/);
 assert.match(css,/@keyframes ks-m02/);
 assert.match(css,/@keyframes ks-m03/);
 assert.match(app,/path="\/simulacao-entregas" element=\{<Navigate to="\/gerencia\?aba=motoboys"/);
 assert.match(read('frontend/src/pages/Gerencia/index.jsx'),/<SimulacaoEntregas \/>/);
});

test('fotografias de demonstração ficam locais e preservam o cardápio do banco',()=>{
 const helper=read('frontend/src/lib/productImages.js');
 const seed=read('backend/scripts/seed.js');
 assert.match(helper,/if \(product\?\.image_path\) return product\.image_path/);
 assert.match(helper,/pizza-doce\.svg/);
 const count=(seed.match(/\['[^']+','Pizzas (?:salgadas|doces)'/g)||[]).length;
 assert.equal(count,78);
 for(const name of ['calabresa','marguerita','frango','queijos']){
  const pathName=path.join(root,`frontend/public/demo/pizza-${name}.webp`);
  assert.ok(fs.statSync(pathName).size>20_000,`${name} deve existir como arquivo local`);
 }
});
