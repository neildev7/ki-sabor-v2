#!/bin/sh
set -eu
umask 077
ROOT=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
COMPOSE="$ROOT/ops/compose.yml"
SRC=${1:-}
[ -n "$SRC" ] && [ -d "$SRC" ] || { echo 'Uso: ops/restore.sh <diretorio-do-backup>' >&2; exit 2; }
for f in database.sql uploads.tar.gz manifest.json SHA256SUMS SHA256SUMS.sha256;do [ -f "$SRC/$f" ] || { echo "Backup incompleto: $f" >&2;exit 2;};done
( cd "$SRC" && sha256sum -c SHA256SUMS.sha256 >/dev/null && sha256sum -c SHA256SUMS )
ABS_SRC=$(CDPATH= cd -- "$SRC" && pwd)
docker compose -f "$COMPOSE" run --rm --no-deps -v "$ABS_SRC:/backup:ro" backend node scripts/verify-backup-keys.js /backup/manifest.json
PRE="$ROOT/backups/pre-restore-$(date -u +%Y%m%dT%H%M%SZ)"
echo 'Parando entrada pública e aplicação antes do snapshot pré-restore...'
docker compose -f "$COMPOSE" stop caddy backend maintenance >/dev/null 2>&1 || true
echo "Criando backup de segurança atual em $PRE com escrita já interrompida..."
BACKUP_KEEP_STOPPED=1 "$ROOT/ops/backup.sh" "$PRE"
failed() { docker compose -f "$COMPOSE" stop caddy backend maintenance >/dev/null 2>&1 || true; echo 'RESTORE FALHOU. Backend/Caddy permanecerão parados. Use o backup pré-restore para recuperação.' >&2; exit 1; }
trap failed INT TERM HUP

echo 'Restaurando banco...'
if ! docker compose -f "$COMPOSE" exec -T mysql sh -lc 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" -e "DROP DATABASE IF EXISTS ki_sabor; CREATE DATABASE ki_sabor CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;"';then failed;fi
if ! docker compose -f "$COMPOSE" exec -T mysql sh -lc 'exec mysql -uroot -p"$MYSQL_ROOT_PASSWORD" ki_sabor' < "$SRC/database.sql";then failed;fi

echo 'Restaurando fotos...'
if ! docker compose -f "$COMPOSE" run --rm --no-deps --entrypoint sh backend -lc 'rm -rf /data/uploads/* /data/uploads/.[!.]* /data/uploads/..?* 2>/dev/null || true; tar -C /data/uploads -xzf -' < "$SRC/uploads.tar.gz";then failed;fi

echo 'Validando banco restaurado com usuário runtime...'
if ! docker compose -f "$COMPOSE" run --rm --no-deps backend node scripts/readiness.js;then failed;fi

if ! docker compose -f "$COMPOSE" up -d backend;then failed;fi
i=0;until docker compose -f "$COMPOSE" exec -T backend node -e "fetch('http://127.0.0.1:3000/api/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))";do i=$((i+1));[ "$i" -lt 30 ] || failed;sleep 2;done
if ! docker compose -f "$COMPOSE" up -d maintenance caddy;then failed;fi
trap - INT TERM HUP
echo 'Restore concluído e readiness aprovado.'
