#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$SCRIPT_DIR"

if [[ "${1:-}" == "--docker" ]] || (! command -v node >/dev/null 2>&1 && command -v docker >/dev/null 2>&1 && [[ -f "$ROOT_DIR/docker-compose.yml" ]]); then
  cd "$ROOT_DIR"
  echo "Menjalankan Frontend Admin/Teacher melalui Docker Compose..."
  docker compose up -d frontend
  exec docker compose logs -f frontend
fi

exec npm run dev
