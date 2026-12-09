#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$SCRIPT_DIR"

if [[ "${1:-}" == "--docker" ]] || (! command -v node >/dev/null 2>&1 && command -v docker >/dev/null 2>&1 && [[ -f "$ROOT_DIR/docker-compose.yml" ]]); then
  echo "[Frontend] Mode Docker terdeteksi..."
  if [[ ! -f .env ]]; then
    if [[ ! -f .env.example ]]; then
      echo "ERROR: .env.example was not found."
      exit 1
    fi
    cp .env.example .env
    echo "Created .env from .env.example. Confirm VITE_API_BASE_URL matches the backend address."
  else
    echo "Keeping existing .env."
  fi
  (cd "$ROOT_DIR" && docker compose build frontend)
  echo "Frontend Docker image build complete."
  exit 0
fi

echo "[Frontend] Checking Node.js..."
if ! command -v node >/dev/null 2>&1; then
  echo "ERROR: Node.js was not found. Install Node.js 20+ or run with --docker."
  exit 1
fi

NODE_MAJOR="$(node -p "Number(process.versions.node.split('.')[0])")"
if [[ "$NODE_MAJOR" -lt 20 ]]; then
  echo "ERROR: Node.js 20+ is required."
  exit 1
fi

if [[ ! -f .env ]]; then
  if [[ ! -f .env.example ]]; then
    echo "ERROR: .env.example was not found."
    exit 1
  fi
  cp .env.example .env
  echo "Created .env from .env.example. Confirm VITE_API_BASE_URL matches the backend address."
else
  echo "Keeping existing .env."
fi

echo "Installing frontend dependencies..."
if [[ -f package-lock.json ]]; then
  npm ci
else
  npm install
fi

echo ""
echo "Frontend setup complete."
echo "Next: configure Frontend-LMS-Admin-Teacher/.env, then run ./start.sh."
