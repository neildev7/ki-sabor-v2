import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const compose=read('ops/compose.yml');
function service(name){
  const lines=compose.split(/\r?\n/);let start=lines.findIndex(l=>new RegExp(`^  ${name}:\\s*$`).test(l));
  if(start<0)throw new Error(`Serviço ausente no Compose: ${name}`);
  let end=lines.length;for(let i=start+1;i<lines.length;i++)if(/^  [A-Za-z0-9_-]+:\s*$/.test(lines[i])){end=i;break}
  return lines.slice(start,end).join('\n');
}
function must(cond,msg){if(!cond)throw new Error(msg)}
const mysql=service('mysql'),migrate=service('migrate'),seed=service('seed'),backend=service('backend'),maintenance=service('maintenance'),caddy=service('caddy');
must(/image:\s*mysql:8\.4/.test(mysql),'MySQL deve permanecer em 8.4');
must(!/\bports:/.test(mysql),'MySQL não pode publicar portas');
for(const [name,block] of [['backend',backend],['maintenance',maintenance],['migrate',migrate],['seed',seed]])must(!block.includes('MYSQL_ROOT_PASSWORD'),`${name} não pode receber MYSQL_ROOT_PASSWORD`);
must(/DB_USER:\s*ki_sabor_app/.test(backend),'Backend deve usar somente usuário runtime');
must(/DB_USER:\s*ki_sabor_app/.test(maintenance),'Maintenance deve usar somente usuário runtime');
must(/DB_USER:\s*ki_sabor_migrator/.test(migrate),'Migrator deve usar usuário separado');
for(const [name,block] of [['db-prepare',service('db-prepare')],['migrate',migrate],['seed',seed]])must(/profiles:\s*\["admin"\]/.test(block),`${name} deve ficar fora do docker compose up padrão via profile admin`);

must(/read_only:\s*true/.test(backend),'Backend deve usar filesystem read-only');
must(/read_only:\s*true/.test(maintenance),'Maintenance deve usar filesystem read-only');
must(/db-restrict:\s*\{condition:\s*service_completed_successfully\}/.test(backend),'Backend deve exigir db-restrict concluído antes de subir');
must(/db-restrict:\s*\{condition:\s*service_completed_successfully\}/.test(maintenance),'Maintenance deve exigir db-restrict concluído antes de subir');
must(!/\bports:/.test(backend),'Backend não pode publicar portas');
must(!/\bports:/.test(maintenance),'Maintenance não pode publicar portas');
must(/uploads_data:\/uploads:ro/.test(caddy),'Caddy deve montar uploads como read-only');
must(/ports:/.test(caddy),'Somente Caddy deve publicar HTTP/HTTPS');
const dockerBackend=read('ops/Dockerfile.backend');
must((dockerBackend.match(/FROM node:24\.20\.0-alpine/g)||[]).length>=2,'Imagem backend deve permanecer fixada em Node 24.20.0');
must(/USER app/.test(dockerBackend),'Backend final deve executar sem root');
const dockerCaddy=read('ops/Dockerfile.caddy');
must(/FROM caddy:2\.11\.4-alpine/.test(dockerCaddy),'Caddy deve permanecer fixado em 2.11.4');
const dockerIgnore=read('.dockerignore');
for(const required of ['**/node_modules','**/.env','**/.git','backups'])must(dockerIgnore.includes(required),`.dockerignore sem proteção obrigatória: ${required}`);
const caddyCommon=read('ops/Caddyfile.common');
const caddyLocal=read('ops/Caddyfile.local');
for(const required of ['Strict-Transport-Security','Content-Security-Policy','Permissions-Policy','X-Content-Type-Options','reverse_proxy backend:3000','Cache-Control "no-store"'])must(caddyCommon.includes(required),`Caddy sem requisito: ${required}`);
must(!/request_body\s*\{[^\n}]*max_size[^\n}]*\}/.test(caddyCommon),'Caddyfile.common não pode compactar request_body em uma linha; Caddy 2.11 rejeita essa sintaxe');
must(caddyLocal.includes('tls internal')&&caddyLocal.includes('{$DEPLOY_DOMAIN}'),'Caddy local deve usar CA interna sem alterar produção');
must(dockerCaddy.includes('Caddyfile.local'),'Imagem Caddy precisa incluir configuração local explícita');
const gate=read('ops/release-gate.sh');
for(const required of ['npm ci','npm run build','docker compose','migrate-safe.sh','integration-gate.js','backup.sh','restore.sh','KI-SABOR RELEASE GATE: APROVADO'])must(gate.includes(required),`Gate sem etapa obrigatória: ${required}`);
must(gate.includes('SHOW GRANTS FOR')&&gate.includes('Migrator manteve privilégio DDL'),'Gate precisa provar que o migrator perdeu DDL após migrations');
must(gate.includes('up -d backend maintenance caddy'),'Gate de produção precisa subir e exercitar o serviço automático de maintenance');
must(gate.includes('HTML principal sem Cache-Control no-store'),'Gate precisa provar no-store no HTML principal');
must(gate.includes('Cookie __Host- não pode possuir Domain'),'Gate precisa provar ausência de Domain no cookie __Host-');
const runbook=read('docs/RUNBOOK_PRODUCAO.md');
must(runbook.includes('up -d backend maintenance caddy'),'Runbook deve subir maintenance junto da aplicação');
const envExample=read('ops/.env.production.example');
for(const required of ['DEPLOY_DOMAIN=','APP_ORIGIN=https://','MYSQL_ROOT_PASSWORD=','MYSQL_APP_PASSWORD=','MYSQL_MIGRATOR_PASSWORD=','SESSION_SECRET=','DATA_ENCRYPTION_KEY=','CADDY_CONFIG=Caddyfile'])must(envExample.includes(required),`.env.production.example sem ${required}`);
const localEnv=read('ops/.env.local.example');must(localEnv.includes('CADDY_CONFIG=Caddyfile.local')&&localEnv.includes('pedido.kisabor.test'),'Exemplo local deve configurar domínio .test e Caddy interno');


const dbPrepare=read('ops/db-prepare.sh'),dbRestrict=read('ops/db-restrict.sh');
for(const script of [dbPrepare,dbRestrict]){
  must(script.includes("REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'ki_sabor_app'@'%';"),'Scripts de banco devem limpar grants antigos do runtime');
  must(script.includes("REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'ki_sabor_migrator'@'%';"),'Scripts de banco devem limpar grants antigos do migrator');
}
must(dbPrepare.includes('CREATE,ALTER,DROP,INDEX,REFERENCES'),'db-prepare deve conceder DDL temporário ao migrator');
must(!dbRestrict.includes('CREATE,ALTER,DROP,INDEX,REFERENCES'),'db-restrict não pode manter DDL no migrator');

const integration=fs.readFileSync(path.join(root,'backend','scripts','integration-gate.js'),'utf8');
must(integration.includes("assistedKey=idem('assisted')")&&integration.includes('Retry não reconstruiu o mesmo segredo de acompanhamento cifrado'),'Gate precisa provar idempotência do Pedido Assistido e reconstrução do trackingToken');
must(integration.includes("p.name==='Calabresa'")&&integration.includes("flavorIds:[Number(costela.id),Number(calabresa.id)]")&&integration.includes('half_half_enabled'),'Gate de produção precisa provar meio a meio real junto do fluxo Costela');
const seedSourceForGate=read('backend/scripts/seed.js');
must(seedSourceForGate.includes("['Calabresa','Pizzas salgadas'")&&seedSourceForGate.includes('SELECT id FROM products WHERE name=? LIMIT 1')&&integration.includes("p.name==='Calabresa'"),'Gate integrado deve procurar exatamente o sabor criado pelo seed limpo e o seed deve permanecer idempotente');


const frontendPkg=JSON.parse(read('frontend/package.json'));
must(frontendPkg.scripts?.check==='node ../backend/scripts/check-frontend.js','Frontend precisa expor npm run check alinhado ao CI');
const backup=read('ops/backup.sh'),restore=read('ops/restore.sh');
must(backup.includes('BACKUP_KEEP_STOPPED'),'Backup precisa suportar snapshot sem religar escrita durante restore');
must(restore.indexOf("stop caddy backend maintenance")<restore.indexOf('BACKUP_KEEP_STOPPED=1'),'Restore deve cortar tráfego antes do snapshot pré-restore');
must(restore.includes('BACKUP_KEEP_STOPPED=1'),'Restore deve manter stack de escrita parada durante snapshot pré-restore');
must(restore.includes('failed() { docker compose -f "$COMPOSE" stop caddy backend maintenance'),'Restore precisa desligar novamente serviços se qualquer etapa pós-restore falhar');
must(restore.includes('if ! docker compose -f "$COMPOSE" up -d backend;then failed;fi'),'Falha ao subir backend restaurado deve entrar no fail-safe');
must(restore.includes('if ! docker compose -f "$COMPOSE" up -d maintenance caddy;then failed;fi'),'Falha ao religar Caddy/maintenance deve entrar no fail-safe');
const deliveryRoute=read('backend/src/routes/delivery.js');
must(deliveryRoute.includes('assertSameDeliveryRegion(addresses)'),'Despacho precisa impor mesma região no backend');
const ordersService=read('backend/src/services/orders.js');
must(/if\(op\.pauseDelivery!==false\)fail\('MENU_CLOSED',409\);\s*await assertChannelOpen\(c,'DELIVERY'\)/.test(ordersService),'Confirmação de delivery precisa revalidar pausa e agenda');


must(backup.includes('.partial')&&backup.includes('mv "$OUT" "$FINAL"'),'Backup precisa ser publicado atomicamente somente após manifest/hashes completos');
must(backup.includes('DONE=0')&&backup.includes('DONE=1'),'Backup parcial precisa ser removido em falha');

console.log('Ops audit OK');
