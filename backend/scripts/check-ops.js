import fs from 'node:fs';
import caminho from 'node:path';
import { fileURLToPath } from 'node:url';
const raiz=caminho.resolve(caminho.dirname(fileURLToPath(import.meta.url)),'../..');
const ler=p=>fs.readFileSync(caminho.join(raiz,p),'utf8');
const compose=ler('ops/compose.yml');
function servico(nome){
  const lines=compose.split(/\r?\n/);let iniciar=lines.findIndex(l=>new RegExp(`^  ${nome}:\\s*$`).test(l));
  if(iniciar<0)throw new Error(`Serviço ausente no Compose: ${nome}`);
  let end=lines.length;for(let i=iniciar+1;i<lines.length;i++)if(/^  [A-Za-z0-9_-]+:\s*$/.test(lines[i])){end=i;break}
  return lines.slice(iniciar,end).join('\n');
}
function must(cond,mensagem){if(!cond)throw new Error(mensagem)}
const mysql=servico('mysql'),migrate=servico('migrate'),seed=servico('seed'),backend=servico('backend'),manutencao=servico('maintenance'),caddy=servico('caddy');
must(/image:\s*mysql:8\.4/.test(mysql),'MySQL deve permanecer em 8.4');
must(!/\bports:/.test(mysql),'MySQL não pode publicar portas');
for(const [nome,bloqueio] of [['backend',backend],['maintenance',manutencao],['migrate',migrate],['seed',seed]])must(!bloqueio.includes('MYSQL_ROOT_PASSWORD'),`${nome} não pode receber MYSQL_ROOT_PASSWORD`);
must(/DB_USER:\s*ki_sabor_app/.test(backend),'Backend deve usar somente usuário runtime');
must(/DB_USER:\s*ki_sabor_app/.test(manutencao),'Maintenance deve usar somente usuário runtime');
must(/DB_USER:\s*ki_sabor_migrator/.test(migrate),'Migrator deve usar usuário separado');
for(const [nome,bloqueio] of [['db-prepare',servico('db-prepare')],['migrate',migrate],['seed',seed]])must(/profiles:\s*\["admin"\]/.test(bloqueio),`${nome} deve ficar fora do docker compose up padrão via profile admin`);

must(/read_only:\s*true/.test(backend),'Backend deve usar filesystem read-only');
must(/read_only:\s*true/.test(manutencao),'Maintenance deve usar filesystem read-only');
must(/db-restrict:\s*\{condition:\s*service_completed_successfully\}/.test(backend),'Backend deve exigir db-restrict concluído antes de subir');
must(/db-restrict:\s*\{condition:\s*service_completed_successfully\}/.test(manutencao),'Maintenance deve exigir db-restrict concluído antes de subir');
must(!/\bports:/.test(backend),'Backend não pode publicar portas');
must(!/\bports:/.test(manutencao),'Maintenance não pode publicar portas');
must(/uploads_data:\/uploads:ro/.test(caddy),'Caddy deve montar uploads como read-only');
must(/ports:/.test(caddy),'Somente Caddy deve publicar HTTP/HTTPS');
const dockerBackend=ler('ops/Dockerfile.backend');
must((dockerBackend.match(/FROM node:24\.20\.0-alpine/g)||[]).length>=2,'Imagem backend deve permanecer fixada em Node 24.20.0');
must(/USER app/.test(dockerBackend),'Backend final deve executar sem root');
const dockerCaddy=ler('ops/Dockerfile.caddy');
must(/FROM caddy:2\.11\.4-alpine/.test(dockerCaddy),'Caddy deve permanecer fixado em 2.11.4');
const dockerIgnore=ler('.dockerignore');
for(const obrigatorio of ['**/node_modules','**/.env','**/.git','backups'])must(dockerIgnore.includes(obrigatorio),`.dockerignore sem proteção obrigatória: ${obrigatorio}`);
const caddyCommon=ler('ops/Caddyfile.common');
const caddyLocal=ler('ops/Caddyfile.local');
for(const obrigatorio of ['Strict-Transport-Security','Content-Security-Policy','Permissions-Policy','X-Content-Type-Options','reverse_proxy backend:3000','Cache-Control "no-store"'])must(caddyCommon.includes(obrigatorio),`Caddy sem requisito: ${obrigatorio}`);
must(!/request_body\s*\{[^\n}]*max_size[^\n}]*\}/.test(caddyCommon),'Caddyfile.common não pode compactar request_body em uma linha; Caddy 2.11 rejeita essa sintaxe');
must(caddyLocal.includes('tls internal')&&caddyLocal.includes('{$DEPLOY_DOMAIN}'),'Caddy local deve usar CA interna sem alterar produção');
must(dockerCaddy.includes('Caddyfile.local'),'Imagem Caddy precisa incluir configuração local explícita');
const gate=ler('ops/release-gate.sh');
for(const obrigatorio of ['npm ci','npm run build','docker compose','migrate-safe.sh','integration-gate.js','backup.sh','restore.sh','KI-SABOR RELEASE GATE: APROVADO'])must(gate.includes(obrigatorio),`Gate sem etapa obrigatória: ${obrigatorio}`);
must(gate.includes('SHOW GRANTS FOR')&&gate.includes('Migrator manteve privilégio DDL'),'Gate precisa provar que o migrator perdeu DDL após migrations');
must(gate.includes('up -d backend maintenance caddy'),'Gate de produção precisa subir e exercitar o serviço automático de maintenance');
must(gate.includes('HTML principal sem Cache-Control no-store'),'Gate precisa provar no-store no HTML principal');
must(gate.includes('Cookie __Host- não pode possuir Domain'),'Gate precisa provar ausência de Domain no cookie __Host-');
const runbook=ler('docs/RUNBOOK_PRODUCAO.md');
must(runbook.includes('up -d backend maintenance caddy'),'Runbook deve subir maintenance junto da aplicação');
const envExample=ler('ops/.env.production.example');
for(const obrigatorio of ['DEPLOY_DOMAIN=','APP_ORIGIN=https://','MYSQL_ROOT_PASSWORD=','MYSQL_APP_PASSWORD=','MYSQL_MIGRATOR_PASSWORD=','SESSION_SECRET=','DATA_ENCRYPTION_KEY=','CADDY_CONFIG=Caddyfile'])must(envExample.includes(obrigatorio),`.env.production.example sem ${obrigatorio}`);
const localEnv=ler('ops/.env.local.example');must(localEnv.includes('CADDY_CONFIG=Caddyfile.local')&&localEnv.includes('pedido.kisabor.test'),'Exemplo local deve configurar domínio .test e Caddy interno');


const dbPrepare=ler('ops/db-prepare.sh'),dbRestrict=ler('ops/db-restrict.sh');
for(const script of [dbPrepare,dbRestrict]){
  must(script.includes("REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'ki_sabor_app'@'%';"),'Scripts de banco devem limpar grants antigos do runtime');
  must(script.includes("REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'ki_sabor_migrator'@'%';"),'Scripts de banco devem limpar grants antigos do migrator');
}
must(dbPrepare.includes('CREATE,ALTER,DROP,INDEX,REFERENCES'),'db-prepare deve conceder DDL temporário ao migrator');
must(!dbRestrict.includes('CREATE,ALTER,DROP,INDEX,REFERENCES'),'db-restrict não pode manter DDL no migrator');

const integration=fs.readFileSync(caminho.join(raiz,'backend','scripts','integration-gate.js'),'utf8');
must(integration.includes("assistedKey=idem('assisted')")&&integration.includes('Retry não reconstruiu o mesmo segredo de acompanhamento cifrado'),'Gate precisa provar idempotência do Pedido Assistido e reconstrução do trackingToken');
must(integration.includes("p.name==='Calabresa'")&&integration.includes("flavorIds:[Number(costela.id),Number(calabresa.id)]")&&integration.includes('half_half_enabled'),'Gate de produção precisa provar meio a meio real junto do fluxo Costela');
const seedSourceForGate=ler('backend/scripts/seed.js');
must(seedSourceForGate.includes("['Calabresa','Pizzas salgadas'")&&seedSourceForGate.includes('SELECT id FROM products WHERE name=? LIMIT 1')&&integration.includes("p.name==='Calabresa'"),'Gate integrado deve procurar exatamente o sabor criado pelo seed limpo e o seed deve permanecer idempotente');


const frontendPkg=JSON.parse(ler('frontend/package.json'));
must(frontendPkg.scripts?.check==='node ../backend/scripts/check-frontend.js','Frontend precisa expor npm run check alinhado ao CI');
const copiaDeSeguranca=ler('ops/backup.sh'),restauracao=ler('ops/restore.sh');
must(copiaDeSeguranca.includes('BACKUP_KEEP_STOPPED'),'Backup precisa suportar snapshot sem religar escrita durante restore');
must(restauracao.indexOf("stop caddy backend maintenance")<restauracao.indexOf('BACKUP_KEEP_STOPPED=1'),'Restore deve cortar tráfego antes do snapshot pré-restore');
must(restauracao.includes('BACKUP_KEEP_STOPPED=1'),'Restore deve manter stack de escrita parada durante snapshot pré-restore');
must(restauracao.includes('failed() { docker compose -f "$COMPOSE" stop caddy backend maintenance'),'Restore precisa desligar novamente serviços se qualquer etapa pós-restore falhar');
must(restauracao.includes('if ! docker compose -f "$COMPOSE" up -d backend;then failed;fi'),'Falha ao subir backend restaurado deve entrar no fail-safe');
must(restauracao.includes('if ! docker compose -f "$COMPOSE" up -d maintenance caddy;then failed;fi'),'Falha ao religar Caddy/maintenance deve entrar no fail-safe');
const deliveryRoute=ler('backend/src/routes/delivery.js');
must(deliveryRoute.includes('exigirMesmaRegiaoDeEntrega(addresses)'),'Despacho precisa impor mesma região no backend');
const ordersService=ler('backend/src/services/orders.js');
must(/if\(operacao\.pauseDelivery!==false\)falhar\('MENU_CLOSED',409\);\s*await assertChannelOpen\(c,'DELIVERY'\)/.test(ordersService),'Confirmação de delivery precisa revalidar pausa e agenda');


must(copiaDeSeguranca.includes('.partial')&&copiaDeSeguranca.includes('mv "$OUT" "$FINAL"'),'Backup precisa ser publicado atomicamente somente após manifest/hashes completos');
must(copiaDeSeguranca.includes('DONE=0')&&copiaDeSeguranca.includes('DONE=1'),'Backup parcial precisa ser removido em falha');

console.log('Auditoria de implantação aprovada');
