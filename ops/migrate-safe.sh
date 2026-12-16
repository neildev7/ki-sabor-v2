#!/bin/sh
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
COMPOSE="$ROOT/ops/compose.yml"
cleanup(){ docker compose -f "$COMPOSE" run --rm --no-deps db-restrict >/dev/null 2>&1 || true; }
trap cleanup EXIT INT TERM
docker compose -f "$COMPOSE" up -d mysql
docker compose -f "$COMPOSE" run --rm db-prepare
docker compose -f "$COMPOSE" run --rm migrate
docker compose -f "$COMPOSE" run --rm --no-deps db-restrict
trap - EXIT INT TERM
