import fs from 'node:fs';
import caminho from 'node:path';
import {fileURLToPath} from 'node:url';
const raiz=caminho.resolve(caminho.dirname(fileURLToPath(import.meta.url)),'../..');
const srcRoot=caminho.join(raiz,'frontend/src');
const arquivos=[];
function walk(diretorio){for(const d of fs.readdirSync(diretorio,{withFileTypes:true})){const p=caminho.join(diretorio,d.name);if(d.isDirectory())walk(p);else if(/\.(js|jsx)$/.test(d.name))arquivos.push(p);}}
walk(srcRoot);
const erros=[];
for(const arquivo of arquivos){
 const texto=fs.readFileSync(arquivo,'utf8'),rel=caminho.relative(raiz,arquivo),nomes=[];
 for(const m of texto.matchAll(/^(?:export\s+default\s+|export\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/gm))nomes.push(m[1]);
 for(const m of texto.matchAll(/^(?:export\s+)?(?:const|let|class)\s+([A-Za-z_$][\w$]*)\b/gm))nomes.push(m[1]);
 const seen=new Set();for(const n of nomes){if(seen.has(n))erros.push(`${rel}: declaração top-level duplicada: ${n}`);seen.add(n);}
 for(const m of texto.matchAll(/from\s+['"](\.[^'"]+)['"]/g)){const spec=m[1],base=caminho.resolve(caminho.dirname(arquivo),spec),candidates=[base,`${base}.js`,`${base}.jsx`,`${base}.css`,caminho.join(base,'index.js'),caminho.join(base,'index.jsx')];if(!candidates.some(x=>fs.existsSync(x)))erros.push(`${rel}: import local inexistente: ${spec}`);}
 if(/style\s*=\s*\{\{/.test(texto))erros.push(`${rel}: style inline incompatível com CSP`);
 if(/dangerouslySetInnerHTML/.test(texto))erros.push(`${rel}: dangerouslySetInnerHTML proibido`);
 for(const m of texto.matchAll(/<img\b([^>]*)>/g))if(!/\balt\s*=/.test(m[1]))erros.push(`${rel}: imagem sem alt`);
 const emoji=/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;if(emoji.test(texto))erros.push(`${rel}: emoji decorativo encontrado`);
}
const index=fs.readFileSync(caminho.join(raiz,'frontend/index.html'),'utf8');
if(!/<html\s+lang=["']pt-BR["']/.test(index))erros.push('frontend/index.html: lang pt-BR ausente');
const app=fs.readFileSync(caminho.join(srcRoot,'App.jsx'),'utf8');
if((`${index}
${app}`.match(/class(?:Name)?=["']skip-link["']/g)||[]).length!==1)erros.push('frontend: deve existir exatamente um skip-link');
const cssFiles=[];function walkCss(diretorio){for(const d of fs.readdirSync(diretorio,{withFileTypes:true})){const p=caminho.join(diretorio,d.name);if(d.isDirectory())walkCss(p);else if(d.name.endsWith('.css'))cssFiles.push(p);}}walkCss(srcRoot);const css=cssFiles.map(p=>fs.readFileSync(p,'utf8')).join('\n');
if(!/:focus-visible/.test(css))erros.push('frontend CSS: foco visível ausente');
if(!/min-height\s*:\s*(?:4[4-9]|[5-9]\d)px/.test(css))erros.push('frontend CSS: alvo mínimo de 44px ausente');
if(!/prefers-reduced-motion/.test(css))erros.push('frontend CSS: reduced-motion ausente');
if(erros.length){console.error(erros.join('\n'));process.exit(1)}
console.log(`Auditoria do frontend aprovada: ${arquivos.length} arquivo(s), imports/CSP/acessibilidade básicos validados`);
