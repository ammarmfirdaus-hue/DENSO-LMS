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
      echo "  --docker  Siapkan .env dan build seluruh image Docker Compose"
      echo "  --local   Install dependensi lokal di host Linux (Node.js + PHP)"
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
  echo "Menyiapkan file .env jika belum ada..."
  for dir in "NATIVE-LMS-Student" "Backend-LMS-Admin-Teacher" "Frontend-LMS-Admin-Teacher"; do
    if [[ ! -f "$ROOT_DIR/$dir/.env" && -f "$ROOT_DIR/$dir/.env.example" ]]; then
      cp "$ROOT_DIR/$dir/.env.example" "$ROOT_DIR/$dir/.env"
      echo "  Dibuat: $dir/.env"
    else
      echo "  Ada:    $dir/.env"
    fi
  done

  echo ""
  echo "Membangun seluruh image Docker DENSO-LMS..."
  docker compose build

  echo ""
  echo "Semua image Docker DENSO-LMS berhasil dibangun."
  echo "Jalankan ./Start-All-Server.sh --docker untuk menyalakan semua service."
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
