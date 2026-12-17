import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const srcRoot=path.join(root,'frontend/src');
const files=[];
function walk(dir){for(const d of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,d.name);if(d.isDirectory())walk(p);else if(/\.(js|jsx)$/.test(d.name))files.push(p);}}
walk(srcRoot);
const errors=[];
for(const file of files){
 const text=fs.readFileSync(file,'utf8'),rel=path.relative(root,file),names=[];
 for(const m of text.matchAll(/^(?:export\s+default\s+|export\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/gm))names.push(m[1]);
 for(const m of text.matchAll(/^(?:export\s+)?(?:const|let|class)\s+([A-Za-z_$][\w$]*)\b/gm))names.push(m[1]);
 const seen=new Set();for(const n of names){if(seen.has(n))errors.push(`${rel}: declaração top-level duplicada: ${n}`);seen.add(n);}
 for(const m of text.matchAll(/from\s+['"](\.[^'"]+)['"]/g)){const spec=m[1],base=path.resolve(path.dirname(file),spec),candidates=[base,`${base}.js`,`${base}.jsx`,`${base}.css`,path.join(base,'index.js'),path.join(base,'index.jsx')];if(!candidates.some(x=>fs.existsSync(x)))errors.push(`${rel}: import local inexistente: ${spec}`);}
 if(/style\s*=\s*\{\{/.test(text))errors.push(`${rel}: style inline incompatível com CSP`);
 if(/dangerouslySetInnerHTML/.test(text))errors.push(`${rel}: dangerouslySetInnerHTML proibido`);
 for(const m of text.matchAll(/<img\b([^>]*)>/g))if(!/\balt\s*=/.test(m[1]))errors.push(`${rel}: imagem sem alt`);
 const emoji=/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;if(emoji.test(text))errors.push(`${rel}: emoji decorativo encontrado`);
}
const index=fs.readFileSync(path.join(root,'frontend/index.html'),'utf8');
if(!/<html\s+lang=["']pt-BR["']/.test(index))errors.push('frontend/index.html: lang pt-BR ausente');
const app=fs.readFileSync(path.join(srcRoot,'App.jsx'),'utf8');
if((`${index}
${app}`.match(/class(?:Name)?=["']skip-link["']/g)||[]).length!==1)errors.push('frontend: deve existir exatamente um skip-link');
const cssFiles=[];function walkCss(dir){for(const d of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,d.name);if(d.isDirectory())walkCss(p);else if(d.name.endsWith('.css'))cssFiles.push(p);}}walkCss(srcRoot);const css=cssFiles.map(p=>fs.readFileSync(p,'utf8')).join('\n');
if(!/:focus-visible/.test(css))errors.push('frontend CSS: foco visível ausente');
if(!/min-height\s*:\s*(?:4[4-9]|[5-9]\d)px/.test(css))errors.push('frontend CSS: alvo mínimo de 44px ausente');
if(!/prefers-reduced-motion/.test(css))errors.push('frontend CSS: reduced-motion ausente');
if(errors.length){console.error(errors.join('\n'));process.exit(1)}
console.log(`Frontend audit OK: ${files.length} arquivo(s), imports/CSP/acessibilidade básicos validados`);
