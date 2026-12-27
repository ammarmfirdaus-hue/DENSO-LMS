#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND="$ROOT_DIR/Backend-LMS-Admin-Teacher"
STUDENT="$ROOT_DIR/NATIVE-LMS-Student"
BACKEND_ENV="$BACKEND/.env"
STUDENT_ENV="$STUDENT/.env"
MODE="auto"

for arg in "$@"; do
  case "$arg" in
    --docker) MODE="docker" ;;
    --local) MODE="local" ;;
    -h|--help)
      echo "Usage: ./Start-All-Datadummy.sh [--docker|--local]"
      echo "  --docker  Run demo data seeders inside Docker containers"
      echo "  --local   Run demo data seeders using local Node.js & PHP"
      exit 0
      ;;
  esac
done

if [[ ! -f "$BACKEND_ENV" ]]; then
  echo "ERROR: Backend .env file not found. Create Backend-LMS-Admin-Teacher/.env first."
  exit 1
fi
if [[ ! -f "$STUDENT_ENV" ]]; then
  echo "ERROR: Student .env file not found. Create NATIVE-LMS-Student/.env first."
  exit 1
fi

if [[ "$MODE" == "auto" ]]; then
  if command -v docker >/dev/null 2>&1 && [[ -f "$ROOT_DIR/docker-compose.yml" ]] && ! command -v node >/dev/null 2>&1; then
    MODE="docker"
  elif command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1 && command -v php >/dev/null 2>&1 && [[ -d "$BACKEND/node_modules" ]]; then
    MODE="local"
  elif command -v docker >/dev/null 2>&1 && [[ -f "$ROOT_DIR/docker-compose.yml" ]]; then
    MODE="docker"
  else
    echo "ERROR: Neither local Node.js/PHP nor Docker runtime is available."
    exit 1
  fi
fi

read_dotenv_value() {
  local file="$1"
  local key="$2"
  local line
  line="$(grep -E "^[[:space:]]*${key}[[:space:]]*=" "$file" | tail -n 1 || true)"
  if [[ -z "$line" ]]; then
    echo ""
    return
  fi
  local val="${line#*=}"
  val="$(echo "$val" | tr -d '\r' | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/^["'\'']//' -e 's/["'\'']$//')"
  echo "$val"
}

ADMIN_DB="$(read_dotenv_value "$BACKEND_ENV" DB_NAME)"
BACKEND_STUDENT_DB="$(read_dotenv_value "$BACKEND_ENV" STUDENT_DB_NAME)"
STUDENT_DB="$(read_dotenv_value "$STUDENT_ENV" DB_NAME)"
BACKEND_STUDENT_HOST="$(read_dotenv_value "$BACKEND_ENV" STUDENT_DB_HOST)"
BACKEND_STUDENT_PORT="$(read_dotenv_value "$BACKEND_ENV" STUDENT_DB_PORT)"
STUDENT_HOST="$(read_dotenv_value "$STUDENT_ENV" DB_HOST)"
STUDENT_PORT="$(read_dotenv_value "$STUDENT_ENV" DB_PORT)"

[[ -z "$BACKEND_STUDENT_DB" ]] && BACKEND_STUDENT_DB="dls_student"
[[ -z "$STUDENT_DB" ]] && STUDENT_DB="dls_student"
[[ -z "$BACKEND_STUDENT_HOST" ]] && BACKEND_STUDENT_HOST="127.0.0.1"
[[ -z "$STUDENT_HOST" ]] && STUDENT_HOST="127.0.0.1"
[[ -z "$BACKEND_STUDENT_PORT" ]] && BACKEND_STUDENT_PORT="3306"
[[ -z "$STUDENT_PORT" ]] && STUDENT_PORT="3306"

if [[ -z "$ADMIN_DB" ]]; then
  echo "ERROR: Set DB_NAME in Backend-LMS-Admin-Teacher/.env before running the seeder."
  exit 1
fi
if [[ "$BACKEND_STUDENT_DB" != "$STUDENT_DB" ]]; then
  echo "ERROR: MySQL database mismatch: Backend STUDENT_DB_NAME='$BACKEND_STUDENT_DB', Student DB_NAME='$STUDENT_DB'."
  exit 1
fi

host_eq=false
if [[ "$BACKEND_STUDENT_HOST" == "$STUDENT_HOST" ]]; then
  host_eq=true
elif [[ ("$BACKEND_STUDENT_HOST" == "localhost" || "$BACKEND_STUDENT_HOST" == "127.0.0.1") && ("$STUDENT_HOST" == "localhost" || "$STUDENT_HOST" == "127.0.0.1") ]]; then
  host_eq=true
fi
if [[ "$BACKEND_STUDENT_PORT" != "$STUDENT_PORT" || "$host_eq" != true ]]; then
  echo "ERROR: MySQL host/port mismatch: backend uses ${BACKEND_STUDENT_HOST}:${BACKEND_STUDENT_PORT} while Student uses ${STUDENT_HOST}:${STUDENT_PORT}."
  exit 1
fi

for db in "$ADMIN_DB" "$STUDENT_DB"; do
  if echo "$db" | grep -iqE '(^|[_-])(prod|production|live)([_-]|$)'; then
    echo "ERROR: Demo seeding is blocked on database '$db'. Use a local or staging database."
    exit 1
  fi
done

echo "Runtime Mode        : ${MODE^^}"
echo "Target Admin/Teacher: $ADMIN_DB"
echo "Target Student      : $STUDENT_DB"
read -rp "Seeder inserts/updates DLS-DEMO records only. Type 'SEED DEMO' to continue: " CONFIRM
if [[ "$CONFIRM" != "SEED DEMO" ]]; then
  echo "Seeder cancelled."
  exit 1
fi

DEMO_PASSWORD=""
cleanup() {
  unset SEED_DEMO SEED_DEMO_PASSWORD STUDENT_PASSWORD DEMO_PASSWORD
}
trap cleanup EXIT

read -rsp "Enter demo account password (12-72 UTF-8 bytes): " DEMO_PASSWORD
echo ""

BYTE_LEN="$(printf '%s' "$DEMO_PASSWORD" | LC_ALL=C wc -c | tr -d ' ')"
if [[ "$BYTE_LEN" -lt 12 || "$BYTE_LEN" -gt 72 ]]; then
  echo "ERROR: Demo password must be 12-72 UTF-8 bytes."
  exit 1
fi

if [[ "$MODE" == "docker" ]]; then
  cd "$ROOT_DIR"
  echo "Running Student (MySQL) seeder via Docker..."
  if docker ps --format '{{.Names}}' | grep -qx 'denso-lms-student'; then
    docker exec -e SEED_DEMO_PASSWORD="$DEMO_PASSWORD" denso-lms-student php /app/NATIVE-LMS-Student/database/migrate.php seed
  else
    docker compose run --rm --no-deps -e SEED_DEMO_PASSWORD="$DEMO_PASSWORD" student php /app/NATIVE-LMS-Student/database/migrate.php seed
  fi

  echo "Running Admin/Teacher/Reviewer (SQL Server) seeder via Docker..."
  if docker ps --format '{{.Names}}' | grep -qx 'denso-lms-backend'; then
    docker exec -e SEED_DEMO_PASSWORD="$DEMO_PASSWORD" denso-lms-backend node /app/Backend-LMS-Admin-Teacher/database/migrate.js seed
  else
    docker compose run --rm --no-deps -e SEED_DEMO_PASSWORD="$DEMO_PASSWORD" backend node /app/Backend-LMS-Admin-Teacher/database/migrate.js seed
  fi
else
  echo "Running Student (MySQL) seeder..."
  (
    cd "$STUDENT"
    SEED_DEMO_PASSWORD="$DEMO_PASSWORD" php database/migrate.php seed
  )

  echo "Running Admin/Teacher/Reviewer (SQL Server) seeder..."
  (
    cd "$BACKEND"
    SEED_DEMO_PASSWORD="$DEMO_PASSWORD" npm run db:seed
  )
fi

echo "Demo data seeding complete across SQL Server and MySQL. Servers were not started."
