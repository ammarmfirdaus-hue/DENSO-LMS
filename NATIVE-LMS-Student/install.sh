#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$SCRIPT_DIR"

if [[ "${1:-}" == "--docker" ]] || (! command -v node >/dev/null 2>&1 && command -v docker >/dev/null 2>&1 && [[ -f "$ROOT_DIR/docker-compose.yml" ]]); then
  echo "[Native PHP] Mode Docker terdeteksi..."
  if [[ ! -f .env ]]; then
    if [[ ! -f .env.example ]]; then
      echo "ERROR: .env.example was not found."
      exit 1
    fi
    cp .env.example .env
    echo "Created .env from .env.example. Configure your database credentials before starting the app."
  else
    echo "Keeping existing .env."
  fi
  (cd "$ROOT_DIR" && docker compose build student)
  echo "Native PHP Docker image build complete."
  exit 0
fi

echo "[Native PHP] Checking required tools..."
if ! command -v php >/dev/null 2>&1; then
  echo "ERROR: PHP was not found. Install PHP 8.1+ or run with --docker."
  exit 1
fi

if ! php -r "exit(PHP_VERSION_ID >= 80100 && extension_loaded('pdo_mysql') ? 0 : 1);"; then
  echo "ERROR: PHP 8.1+ and the pdo_mysql extension are required."
  echo "Enable pdo_mysql in php.ini, then run this installer again."
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "ERROR: Node.js was not found. Install Node.js 20+ or run with --docker."
  exit 1
fi

NODE_MAJOR="$(node -p "Number(process.versions.node.split('.')[0])")"
if [[ "$NODE_MAJOR" -lt 20 ]]; then
  echo "ERROR: Node.js 20+ is required to build the native PHP assets."
  exit 1
fi

if [[ ! -f .env ]]; then
  if [[ ! -f .env.example ]]; then
    echo "ERROR: .env.example was not found."
    exit 1
  fi
  cp .env.example .env
  echo "Created .env from .env.example. Configure your database credentials before starting the app."
else
  echo "Keeping existing .env."
fi

echo "Installing native PHP asset dependencies..."
if [[ -f package-lock.json ]]; then
  npm ci
else
  npm install
fi

echo "Building Tailwind CSS..."
npm run build:css

if [[ -f composer.json ]]; then
  if ! command -v composer >/dev/null 2>&1; then
    echo "ERROR: composer.json exists but Composer is not installed or not in PATH."
    exit 1
  fi
  composer install --no-interaction --prefer-dist
else
  echo "Composer dependencies: none. This native PHP project has no composer.json."
fi

echo ""
echo "Native PHP setup complete."
echo "Next: configure NATIVE-LMS-Student/.env and import the student database schema."
