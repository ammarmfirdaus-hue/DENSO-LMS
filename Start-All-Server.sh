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
      echo "  --docker   Start all services via Docker Compose"
      echo "  --local    Run directly with local Node.js & PHP on Linux host"
      echo "  --build    Rebuild Docker images before starting (Docker mode)"
      echo "  --logs     Stream container logs after startup (Docker mode)"
      echo "  --stop     Stop all Docker Compose containers"
      echo "  --status   Show container or runtime status"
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
    echo "New .env configuration files were created from .env.example."
    echo "Update database credentials and secrets in these files before starting servers:"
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
    echo "ERROR: Neither local Node.js/PHP nor Docker was found."
    exit 1
  fi
fi

if [[ "$MODE" == "docker" ]]; then
  cd "$ROOT_DIR"
  case "$ACTION" in
    stop)
      echo "Stopping DENSO-LMS containers..."
      docker compose down
      exit 0
      ;;
    status)
      docker compose ps
      exit 0
      ;;
  esac

  ensure_env_files

  # Start existing mysql-server container if present and stopped
  if docker ps -a --format '{{.Names}}' | grep -qx 'mysql-server'; then
    if ! docker ps --format '{{.Names}}' | grep -qx 'mysql-server'; then
      echo "Starting mysql-server container..."
      docker start mysql-server >/dev/null
    fi
  fi

  echo "Starting DENSO-LMS via Docker Compose..."
  docker compose up -d $BUILD_FLAG

  echo ""
  echo "=================================================="
  echo " DENSO-LMS Docker Stack Running"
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
    echo "ERROR: $cmd not found in PATH. Install $cmd or run with --docker."
    exit 1
  fi
done

if [[ ! -d "$BACKEND/node_modules" ]]; then
  echo "ERROR: Backend dependencies are missing. Run: ./Install-Runtime-All.sh"
  exit 1
fi
if [[ ! -d "$FRONTEND/node_modules" ]]; then
  echo "ERROR: Frontend dependencies are missing. Run: ./Install-Runtime-All.sh"
  exit 1
fi

ensure_env_files

if grep -q "generate-a-random-secret-at-least-32-bytes" "$BACKEND/.env" 2>/dev/null || \
   grep -q "change-this-password" "$STUDENT/.env" 2>/dev/null; then
  echo ".env still contains sample placeholders. Configure $BACKEND/.env and $STUDENT/.env first."
  exit 1
fi

if ! grep -qE "^DB_USER=.+" "$BACKEND/.env"; then
  echo "Backend .env is missing SQL Server DB_USER."
  exit 1
fi

if [[ "$ACTION" == "status" ]]; then
  EXTRA_ARGS+=("--status-only")
fi

echo "Starting DENSO-LMS Unified Development Runtime Manager on Linux..."
echo "Press Ctrl+C at any time to stop managed runtimes."
echo ""
exec node "$ROOT_DIR/runtime-manager/manager.js" "${EXTRA_ARGS[@]}"
