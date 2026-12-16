#!/bin/sh
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
COMPOSE="$ROOT/ops/compose.yml"
randhex(){ node -e "process.stdout.write(require('crypto').randomBytes($1).toString('hex'))"; }
randb64(){ node -e "process.stdout.write(require('crypto').randomBytes($1).toString('base64'))"; }
export COMPOSE_PROJECT_NAME="kisabor_gate_$(date +%s)_$$"
export DEPLOY_DOMAIN=gate.kisabor.test
export CADDY_CONFIG=Caddyfile.gate
export HTTP_PORT=18080
export HTTPS_PORT=18443
export APP_ORIGIN="https://${DEPLOY_DOMAIN}:${HTTPS_PORT}"
export MYSQL_ROOT_PASSWORD=$(randhex 24)
export MYSQL_APP_PASSWORD=$(randhex 24)
export MYSQL_MIGRATOR_PASSWORD=$(randhex 24)
export SESSION_SECRET=$(randhex 48)
export DATA_ENCRYPTION_KEY=$(randb64 32)
export DATA_ENCRYPTION_KEY_PREVIOUS=
export INITIAL_MANAGER_CODE="gate-manager-$$"
export INITIAL_MANAGER_PIN="$(printf '%06d' $((100000 + ($$ % 899999))))"
export INITIAL_MANAGER_NAME='Gerente Gate'
export PRIVACY_CONTACT='privacidade@gate.invalid'
export GOOGLE_ROUTES_API_KEY=
TMP=$(mktemp -d)
cleanup(){ docker compose -f "$COMPOSE" down -v --remove-orphans >/dev/null 2>&1 || true; rm -rf "$TMP" "$ROOT/backups/pre-restore-"* 2>/dev/null || true; }
trap cleanup EXIT INT TERM

echo '[1/10] Auditoria estática e configuração Compose'
[ "$(node -p 'process.versions.node.split(".")[0]')" = 24 ] || { echo 'Gate exige Node 24 no host.' >&2;exit 1; }
(cd "$ROOT/backend" && npm ci && npm test && npm run check && npm audit --omit=dev --audit-level=high)
(cd "$ROOT/frontend" && npm ci && npm run build && npm audit --audit-level=high)
docker compose -f "$COMPOSE" config -q
for f in "$ROOT"/ops/*.sh;do sh -n "$f";done

echo '[2/10] Build das imagens finais'
docker compose -f "$COMPOSE" build --pull backend caddy

echo '[3/10] Validação dos Caddyfiles final e descartável'
docker compose -f "$COMPOSE" run --rm --no-deps --entrypoint caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
docker compose -f "$COMPOSE" run --rm --no-deps --entrypoint caddy caddy validate --config /etc/caddy/Caddyfile.gate --adapter caddyfile

echo '[4/10] MySQL 8.4 limpo + migrations com DDL temporário'
docker compose -f "$COMPOSE" up -d mysql
"$ROOT/ops/migrate-safe.sh"

echo '[5/10] Seed DML não destrutivo + runtime/migrator sem DDL'
GRANTS=$(docker compose -f "$COMPOSE" exec -T mysql mysql -N -uroot -p"$MYSQL_ROOT_PASSWORD" -e "SHOW GRANTS FOR 'ki_sabor_migrator'@'%';")
printf '%s\n' "$GRANTS" | grep -Eiq '(CREATE|ALTER|DROP|INDEX|REFERENCES)' && { echo 'Migrator manteve privilégio DDL após migrate-safe.' >&2; exit 1; }
if printf '%s\n' "$GRANTS" | grep -Eiq '(SELECT|INSERT|UPDATE|DELETE|ALL PRIVILEGES|GRANT OPTION)'; then
  echo 'Migrator manteve acesso aos dados após a migração.' >&2
  exit 1
fi
docker compose -f "$COMPOSE" run --rm seed
docker compose -f "$COMPOSE" run --rm --no-deps backend node scripts/readiness.js

echo '[6/10] Backend + Caddy HTTPS em NODE_ENV=production'
docker compose -f "$COMPOSE" up -d backend maintenance caddy
i=0;until docker compose -f "$COMPOSE" exec -T backend node -e "fetch('http://127.0.0.1:3000/api/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))";do i=$((i+1));[ "$i" -lt 40 ] || { docker compose -f "$COMPOSE" logs backend caddy;exit 1; };sleep 2;done
i=0;until curl -ksS --resolve ${DEPLOY_DOMAIN}:${HTTPS_PORT}:127.0.0.1 "https://${DEPLOY_DOMAIN}:${HTTPS_PORT}/" -o "$TMP/index.html" -D "$TMP/headers.txt";do i=$((i+1));[ "$i" -lt 30 ] || { docker compose -f "$COMPOSE" logs caddy;exit 1; };sleep 2;done
grep -qi '^strict-transport-security:' "$TMP/headers.txt" || { echo 'HSTS ausente no HTML servido pelo Caddy.' >&2;exit 1; }
grep -qi '^content-security-policy:' "$TMP/headers.txt" || { echo 'CSP ausente no HTML servido pelo Caddy.' >&2;exit 1; }
grep -qi '^permissions-policy:' "$TMP/headers.txt" || { echo 'Permissions-Policy ausente no HTML servido pelo Caddy.' >&2;exit 1; }
grep -qi '^cache-control:.*no-store' "$TMP/headers.txt" || { echo 'HTML principal sem Cache-Control no-store.' >&2;exit 1; }
curl -ksS --resolve ${DEPLOY_DOMAIN}:${HTTPS_PORT}:127.0.0.1 -H "Origin: ${APP_ORIGIN}" -H 'Content-Type: application/json' -d "{\"code\":\"$INITIAL_MANAGER_CODE\",\"pin\":\"$INITIAL_MANAGER_PIN\"}" "https://${DEPLOY_DOMAIN}:${HTTPS_PORT}/api/auth/login" -o "$TMP/login.json" -D "$TMP/login.headers"
grep -qi 'set-cookie: __Host-ks_session=' "$TMP/login.headers" || { echo 'Cookie __Host- ausente via Caddy.' >&2;exit 1; }
grep -i '^set-cookie: __Host-ks_session=' "$TMP/login.headers" | grep -qi 'domain=' && { echo 'Cookie __Host- não pode possuir Domain.' >&2;exit 1; }
grep -qi 'httponly' "$TMP/login.headers" && grep -qi 'secure' "$TMP/login.headers" && grep -qi 'samesite=strict' "$TMP/login.headers" || { echo 'Flags seguras do cookie ausentes via Caddy.' >&2;exit 1; }
curl -ksS --resolve ${DEPLOY_DOMAIN}:${HTTPS_PORT}:127.0.0.1 "https://${DEPLOY_DOMAIN}:${HTTPS_PORT}/staff" -o /dev/null -D "$TMP/staff.headers"
grep -qi '^x-robots-tag:.*noindex' "$TMP/staff.headers" || { echo 'Área sensível sem X-Robots-Tag noindex.' >&2;exit 1; }
grep -qi '^cache-control:.*no-store' "$TMP/staff.headers" || { echo 'Área sensível sem no-store.' >&2;exit 1; }
curl -ksS --resolve ${DEPLOY_DOMAIN}:${HTTPS_PORT}:127.0.0.1 "https://${DEPLOY_DOMAIN}:${HTTPS_PORT}/api/health/live" -o "$TMP/live.json" -D "$TMP/live.headers"
grep -qi '^x-request-id:' "$TMP/live.headers" || { echo 'API sem X-Request-Id via Caddy.' >&2;exit 1; }
grep -qi '^cache-control:.*no-store' "$TMP/live.headers" || { echo 'API sem no-store via Caddy.' >&2;exit 1; }
ASSET=$(grep -oE '/assets/[^" ]+' "$TMP/index.html" | head -n1 || true)
[ -n "$ASSET" ] || { echo 'Build Vite sem asset hash referenciado.' >&2;exit 1; }
curl -ksS --resolve ${DEPLOY_DOMAIN}:${HTTPS_PORT}:127.0.0.1 "https://${DEPLOY_DOMAIN}:${HTTPS_PORT}$ASSET" -o /dev/null -D "$TMP/asset.headers"
grep -qi '^cache-control:.*max-age=31536000.*immutable' "$TMP/asset.headers" || { echo 'Asset Vite sem cache longo immutable.' >&2;exit 1; }

echo '[7/10] Fluxo integrado Costela + Expedição + idempotência + fiscal'
docker compose -f "$COMPOSE" run --rm --no-deps \
  -e GATE_BASE_URL=http://backend:3000 \
  -e GATE_ORIGIN=${APP_ORIGIN} \
  -e GATE_MANAGER_CODE="$INITIAL_MANAGER_CODE" \
  -e GATE_MANAGER_PIN="$INITIAL_MANAGER_PIN" \
  backend node scripts/integration-gate.js

echo '[8/10] Backup completo banco + fotos + fingerprints'
"$ROOT/ops/backup.sh" "$TMP/backups"
SNAP=$(find "$TMP/backups" -mindepth 1 -maxdepth 1 -type d -name 'ki-sabor-*' | head -n1)
[ -n "$SNAP" ] || { echo 'Backup do gate não foi criado.' >&2;exit 1; }

echo '[9/10] Restore fail-safe e prova de reversão'
docker compose -f "$COMPOSE" exec -T mysql sh -lc 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" ki_sabor -e "INSERT INTO settings(setting_key,value_json) VALUES (\"gate_after_backup\",JSON_OBJECT(\"present\",true)) ON DUPLICATE KEY UPDATE value_json=VALUES(value_json);"'
"$ROOT/ops/restore.sh" "$SNAP"
if docker compose -f "$COMPOSE" exec -T mysql sh -lc 'mysql -N -uroot -p"$MYSQL_ROOT_PASSWORD" ki_sabor -e "SELECT 1 FROM settings WHERE setting_key=\"gate_after_backup\""' | grep -q 1;then echo 'Restore não reverteu mutação pós-backup.' >&2;exit 1;fi

echo '[10/10] Readiness final'
docker compose -f "$COMPOSE" run --rm --no-deps backend node scripts/readiness.js
echo 'KI-SABOR RELEASE GATE: APROVADO'
