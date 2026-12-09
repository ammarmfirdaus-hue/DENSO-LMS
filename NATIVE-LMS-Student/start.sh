#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$SCRIPT_DIR"

if [[ "${1:-}" == "--docker" ]] || (! command -v php >/dev/null 2>&1 && command -v docker >/dev/null 2>&1 && [[ -f "$ROOT_DIR/docker-compose.yml" ]]); then
  cd "$ROOT_DIR"
  echo "Menjalankan Student Portal PHP melalui Docker Compose..."
  docker compose up -d backend student
  exec docker compose logs -f student
fi

exec php -S 127.0.0.1:8082 -t public public/router.php
