#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MODE="auto"

for arg in "$@"; do
  case "$arg" in
    --docker) MODE="docker" ;;
    --local) MODE="local" ;;
    -h|--help)
      echo "Usage: ./Install-Runtime-All.sh [--docker|--local]"
      echo "  --docker  Prepare .env files and build all Docker Compose images"
      echo "  --local   Install local dependencies on Linux host (Node.js + PHP)"
      exit 0
      ;;
  esac
done

if [[ "$MODE" == "auto" ]]; then
  if command -v docker >/dev/null 2>&1 && [[ -f "$ROOT_DIR/docker-compose.yml" ]] && ! command -v node >/dev/null 2>&1; then
    MODE="docker"
  else
    MODE="local"
  fi
fi

cd "$ROOT_DIR"

if [[ "$MODE" == "docker" ]]; then
  echo "Preparing missing .env files from templates..."
  for dir in "NATIVE-LMS-Student" "Backend-LMS-Admin-Teacher" "Frontend-LMS-Admin-Teacher"; do
    if [[ ! -f "$ROOT_DIR/$dir/.env" && -f "$ROOT_DIR/$dir/.env.example" ]]; then
      cp "$ROOT_DIR/$dir/.env.example" "$ROOT_DIR/$dir/.env"
      echo "  Created: $dir/.env"
    else
      echo "  Exists:  $dir/.env"
    fi
  done

  echo ""
  echo "Building all DENSO-LMS Docker images..."
  docker compose build

  echo ""
  echo "All DENSO-LMS Docker images built successfully."
  echo "Run ./Start-All-Server.sh --docker to start all services."
  exit 0
fi

echo "Installing Native PHP student project..."
"$ROOT_DIR/NATIVE-LMS-Student/install.sh"

echo ""
echo "Installing Admin and Teacher backend..."
"$ROOT_DIR/Backend-LMS-Admin-Teacher/install.sh"

echo ""
echo "Installing Admin and Teacher frontend..."
"$ROOT_DIR/Frontend-LMS-Admin-Teacher/install.sh"

echo ""
echo "All project dependencies and local assets are installed."
echo "Configure each project's .env and database before starting the servers."
