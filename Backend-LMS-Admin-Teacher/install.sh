#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$SCRIPT_DIR"

if [[ "${1:-}" == "--docker" ]] || (! command -v node >/dev/null 2>&1 && command -v docker >/dev/null 2>&1 && [[ -f "$ROOT_DIR/docker-compose.yml" ]]); then
  echo "[Backend API] Mode Docker terdeteksi..."
  if [[ ! -f .env ]]; then
    if [[ ! -f .env.example ]]; then
      echo "ERROR: .env.example was not found."
      exit 1
    fi
    cp .env.example .env
    echo "Created .env from .env.example. Configure SQL Server credentials & JWT_SECRET before starting."
  else
    echo "Keeping existing .env."
  fi
  (cd "$ROOT_DIR" && docker compose build backend)
  echo "Backend Docker image build complete."
  exit 0
fi

echo "[Backend API] Checking Node.js..."
if ! command -v node >/dev/null 2>&1; then
  echo "ERROR: Node.js was not found. Install Node.js 20+ (22+ recommended) or run with --docker."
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
  node -e "const fs=require('fs'),crypto=require('crypto');let s=fs.readFileSync('.env.example','utf8');s=s.replace(/^JWT_SECRET=.*$/m,'JWT_SECRET='+crypto.randomBytes(48).toString('base64url'));fs.writeFileSync('.env',s,{flag:'wx'});"
  echo "Created .env with a fresh random JWT secret. Configure SQL Server credentials before starting the API."
else
  echo "Keeping existing .env."
fi

echo "Installing backend dependencies..."
if [[ -f package-lock.json ]]; then
  npm ci
else
  npm install
fi

echo ""
echo "Backend setup complete."
echo "Next: configure Backend-LMS-Admin-Teacher/.env and apply the SQL Server schema."
