import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import caminho from 'node:path';
import {fileURLToPath} from 'node:url';
const raiz=caminho.resolve(caminho.dirname(fileURLToPath(import.meta.url)),'../..');
const ler=(s)=>fs.readFileSync(caminho.join(raiz,s),'utf8');

test('simulação de motoboys é isolada do backend e visivelmente fictícia',()=>{
 const simulado=ler('frontend/src/pages/SimulacaoEntregas/index.jsx');
 const css=ler('frontend/src/pages/SimulacaoEntregas/SimulacaoEntregas.css');
 const app=ler('frontend/src/App.jsx');
 assert.match(simulado,/AMBIENTE DE DEMONSTRAÇÃO/);
 assert.match(simulado,/Nenhuma localização real/);
 assert.match(simulado,/openstreetmap\.org\/export\/embed\.html/);
 assert.doesNotMatch(simulado,/api\.(?:post|get|put|delete)\(/);
 assert.doesNotMatch(simulado,/navigator\.geolocation/);
 assert.doesNotMatch(simulado,/style\s*=\s*\{\{/);
 assert.match(css,/@keyframes ks-m01/);
 assert.match(css,/@keyframes ks-m02/);
 assert.match(css,/@keyframes ks-m03/);
 assert.match(app,/path="\/simulacao-entregas" element=\{<Navigate to="\/gerencia\?aba=motoboys"/);
 assert.match(ler('frontend/src/pages/Gerencia/index.jsx'),/<SimulacaoEntregas \/>/);
});

test('fotografias de demonstração ficam locais e preservam o cardápio do banco',()=>{
 const helper=ler('frontend/src/lib/productImages.js');
 const seed=ler('backend/scripts/seed.js');
 assert.match(helper,/if \(produto\?\.image_path\) return produto\.image_path/);
 assert.match(helper,/pizza-doce\.svg/);
 const contagem=(seed.match(/\['[^']+','Pizzas (?:salgadas|doces)'/g)||[]).length;
 assert.equal(contagem,78);
 for(const nome of ['calabresa','marguerita','frango','queijos']){
  const pathName=caminho.join(raiz,`frontend/public/demo/pizza-${nome}.webp`);
  assert.ok(fs.statSync(pathName).size>20_000,`${nome} deve existir como arquivo local`);
 }
});
