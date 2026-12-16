#!/bin/sh
set -eu
umask 077
ROOT=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
COMPOSE="$ROOT/ops/compose.yml"
BASE=${1:-"$ROOT/backups"}
RETENTION_DAYS=${BACKUP_RETENTION_DAYS:-14}
KEEP_STOPPED=${BACKUP_KEEP_STOPPED:-0}
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
FINAL="$BASE/ki-sabor-$STAMP"
OUT="$BASE/.ki-sabor-$STAMP.partial"
DONE=0
mkdir -p "$BASE"
rm -rf "$OUT"
mkdir -p "$OUT"
BACKEND_WAS_RUNNING=$(docker compose -f "$COMPOSE" ps --status running -q backend 2>/dev/null || true)
CADDY_WAS_RUNNING=$(docker compose -f "$COMPOSE" ps --status running -q caddy 2>/dev/null || true)
MAINT_WAS_RUNNING=$(docker compose -f "$COMPOSE" ps --status running -q maintenance 2>/dev/null || true)
resume(){
  [ "$KEEP_STOPPED" = 1 ] && return 0
  [ -z "$BACKEND_WAS_RUNNING" ] || docker compose -f "$COMPOSE" up -d backend >/dev/null 2>&1 || true
  [ -z "$CADDY_WAS_RUNNING" ] || docker compose -f "$COMPOSE" up -d caddy >/dev/null 2>&1 || true
  [ -z "$MAINT_WAS_RUNNING" ] || docker compose -f "$COMPOSE" up -d maintenance >/dev/null 2>&1 || true
}
cleanup(){ [ "$DONE" = 1 ] || rm -rf "$OUT"; resume; }
trap cleanup EXIT INT TERM
[ -z "$CADDY_WAS_RUNNING" ] || docker compose -f "$COMPOSE" stop caddy >/dev/null
[ -z "$BACKEND_WAS_RUNNING" ] || docker compose -f "$COMPOSE" stop backend >/dev/null
[ -z "$MAINT_WAS_RUNNING" ] || docker compose -f "$COMPOSE" stop maintenance >/dev/null

echo 'Gerando snapshot consistente do banco...'
docker compose -f "$COMPOSE" exec -T mysql sh -lc 'exec mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction --quick --routines --triggers --events --set-gtid-purged=OFF ki_sabor' > "$OUT/database.sql"
echo 'Copiando fotos...'
docker compose -f "$COMPOSE" run --rm --no-deps --entrypoint sh backend -lc 'tar -C /data/uploads -czf - .' > "$OUT/uploads.tar.gz"
echo 'Identificando fingerprints de chaves necessárias...'
REQ=$(docker compose -f "$COMPOSE" run --rm --no-deps backend node scripts/key-requirements.js)
DB_SHA=$(sha256sum "$OUT/database.sql" | awk '{print $1}')
UP_SHA=$(sha256sum "$OUT/uploads.tar.gz" | awk '{print $1}')
export REQ DB_SHA UP_SHA STAMP
node - <<'NODE' > "$OUT/manifest.json"
const req=JSON.parse(process.env.REQ);
process.stdout.write(JSON.stringify({version:1,createdAt:process.env.STAMP,databaseSha256:process.env.DB_SHA,uploadsSha256:process.env.UP_SHA,requiredKeyFingerprints:req.requiredKeyFingerprints},null,2)+'\n');
NODE
( cd "$OUT" && sha256sum database.sql uploads.tar.gz manifest.json > SHA256SUMS )
( cd "$OUT" && sha256sum SHA256SUMS > SHA256SUMS.sha256 )
chmod 600 "$OUT"/*
mv "$OUT" "$FINAL"
DONE=1
find "$BASE" -mindepth 1 -maxdepth 1 -type d -name 'ki-sabor-*' -mtime "+$RETENTION_DAYS" -exec rm -rf {} + 2>/dev/null || true
echo "Backup concluído: $FINAL"
