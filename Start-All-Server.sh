#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND="$ROOT_DIR/Backend-LMS-Admin-Teacher"
FRONTEND="$ROOT_DIR/Frontend-LMS-Admin-Teacher"
STUDENT="$ROOT_DIR/NATIVE-LMS-Student"

MODE="auto"
BUILD_FLAG=""
FOLLOW_LOGS=false
ACTION="start"
EXTRA_ARGS=()

for arg in "$@"; do
  case "$arg" in
    --docker) MODE="docker" ;;
    --local) MODE="local" ;;
    --build) BUILD_FLAG="--build" ;;
    --logs) FOLLOW_LOGS=true ;;
    --stop) ACTION="stop" ;;
    --status) ACTION="status" ;;
    -h|--help)
      echo "Usage: ./Start-All-Server.sh [--docker|--local] [--build] [--logs] [--stop] [--status]"
      echo "  --docker   Jalankan semua service lewat Docker Compose"
      echo "  --local    Jalankan langsung dengan Node.js & PHP di host Linux"
      echo "  --build    Rebuild image Docker sebelum start (khusus mode Docker)"
      echo "  --logs     Ikuti live log container setelah start (khusus mode Docker)"
      echo "  --stop     Hentikan semua container Docker Compose"
      echo "  --status   Tampilkan status container / runtime"
      exit 0
      ;;
    *) EXTRA_ARGS+=("$arg") ;;
  esac
done

ensure_env_files() {
  local created=0
  for dir in "$BACKEND" "$FRONTEND" "$STUDENT"; do
    if [[ ! -f "$dir/.env" && -f "$dir/.env.example" ]]; then
      cp "$dir/.env.example" "$dir/.env"
      created=1
    fi
  done

  if [[ "$created" -eq 1 ]]; then
    echo "Konfigurasi .env baru dibuat dari .env.example."
    echo "Edit kredensial dan secret pada file berikut sebelum menjalankan server:"
    echo "  $BACKEND/.env"
    echo "  $STUDENT/.env"
    exit 1
  fi
}

if [[ "$MODE" == "auto" ]]; then
  if command -v docker >/dev/null 2>&1 && [[ -f "$ROOT_DIR/docker-compose.yml" ]] && ! command -v node >/dev/null 2>&1; then
    MODE="docker"
  elif command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1 && command -v php >/dev/null 2>&1; then
    MODE="local"
  elif command -v docker >/dev/null 2>&1 && [[ -f "$ROOT_DIR/docker-compose.yml" ]]; then
    MODE="docker"
  else
    echo "ERROR: Node.js/PHP lokal maupun Docker tidak ditemukan."
    exit 1
  fi
fi

if [[ "$MODE" == "docker" ]]; then
  cd "$ROOT_DIR"
  case "$ACTION" in
    stop)
      echo "Menghentikan container DENSO-LMS..."
      docker compose down
      exit 0
      ;;
    status)
      docker compose ps
      exit 0
      ;;
  esac

  ensure_env_files

  # Pastikan container mysql-server existing aktif jika ada
  if docker ps -a --format '{{.Names}}' | grep -qx 'mysql-server'; then
    if ! docker ps --format '{{.Names}}' | grep -qx 'mysql-server'; then
      echo "Menyalakan container mysql-server..."
      docker start mysql-server >/dev/null
    fi
  fi

  echo "Menjalankan DENSO-LMS melalui Docker Compose..."
  docker compose up -d $BUILD_FLAG

  echo ""
  echo "=================================================="
  echo " DENSO-LMS Docker Stack Aktif"
  echo "=================================================="
  echo " Backend API : http://127.0.0.1:3001/health"
  echo " Frontend    : http://127.0.0.1:5173"
  echo " Student PHP : http://127.0.0.1:8082"
  echo " SQL Server  : 127.0.0.1:1433"
  echo " MySQL       : 127.0.0.1:3306"
  echo "=================================================="

  if [[ "$FOLLOW_LOGS" == true ]]; then
    docker compose logs -f backend frontend student
  fi
  exit 0
fi

# Local Linux mode
for cmd in node npm php; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "ERROR: $cmd belum ditemukan di PATH. Install $cmd atau jalankan dengan --docker."
    exit 1
  fi
done

if [[ ! -d "$BACKEND/node_modules" ]]; then
  echo "ERROR: Dependency backend belum terpasang. Jalankan: ./Install-Runtime-All.sh"
  exit 1
fi
if [[ ! -d "$FRONTEND/node_modules" ]]; then
  echo "ERROR: Dependency frontend belum terpasang. Jalankan: ./Install-Runtime-All.sh"
  exit 1
fi

ensure_env_files

if grep -q "generate-a-random-secret-at-least-32-bytes" "$BACKEND/.env" 2>/dev/null || \
   grep -q "change-this-password" "$STUDENT/.env" 2>/dev/null; then
  echo "Konfigurasi .env masih berisi nilai contoh. Edit $BACKEND/.env dan $STUDENT/.env terlebih dahulu."
  exit 1
fi

if ! grep -qE "^DB_USER=.+" "$BACKEND/.env"; then
  echo "Backend .env belum memiliki DB_USER SQL Server yang terisi."
  exit 1
fi

if [[ "$ACTION" == "status" ]]; then
  EXTRA_ARGS+=("--status-only")
fi

echo "Menjalankan DENSO-LMS Unified Development Runtime Manager di Linux..."
echo "Tekan Ctrl+C kapan saja untuk menghentikan runtime yang dikelola."
echo ""
exec node "$ROOT_DIR/runtime-manager/manager.js" "${EXTRA_ARGS[@]}"
