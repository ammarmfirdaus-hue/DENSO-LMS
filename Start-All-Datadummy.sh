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
      echo "  --docker  Jalankan seeder data demo di dalam container Docker"
      echo "  --local   Jalankan seeder data demo dengan Node.js & PHP lokal"
      exit 0
      ;;
  esac
done

if [[ ! -f "$BACKEND_ENV" ]]; then
  echo "ERROR: File konfigurasi backend tidak ditemukan. Buat Backend-LMS-Admin-Teacher/.env terlebih dahulu."
  exit 1
fi
if [[ ! -f "$STUDENT_ENV" ]]; then
  echo "ERROR: File konfigurasi student tidak ditemukan. Buat NATIVE-LMS-Student/.env terlebih dahulu."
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
    echo "ERROR: Runtime Node.js/PHP lokal maupun Docker tidak tersedia."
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
  echo "ERROR: Isi DB_NAME pada Backend-LMS-Admin-Teacher/.env sebelum menjalankan seeder."
  exit 1
fi
if [[ "$BACKEND_STUDENT_DB" != "$STUDENT_DB" ]]; then
  echo "ERROR: Target MySQL tidak sama: Backend STUDENT_DB_NAME='$BACKEND_STUDENT_DB', Student DB_NAME='$STUDENT_DB'."
  exit 1
fi

host_eq=false
if [[ "$BACKEND_STUDENT_HOST" == "$STUDENT_HOST" ]]; then
  host_eq=true
elif [[ ("$BACKEND_STUDENT_HOST" == "localhost" || "$BACKEND_STUDENT_HOST" == "127.0.0.1") && ("$STUDENT_HOST" == "localhost" || "$STUDENT_HOST" == "127.0.0.1") ]]; then
  host_eq=true
fi
if [[ "$BACKEND_STUDENT_PORT" != "$STUDENT_PORT" || "$host_eq" != true ]]; then
  echo "ERROR: Koneksi MySQL tidak sama: backend memakai ${BACKEND_STUDENT_HOST}:${BACKEND_STUDENT_PORT} sedangkan Student memakai ${STUDENT_HOST}:${STUDENT_PORT}."
  exit 1
fi

for db in "$ADMIN_DB" "$STUDENT_DB"; do
  if echo "$db" | grep -iqE '(^|[_-])(prod|production|live)([_-]|$)'; then
    echo "ERROR: Seeder demo diblokir untuk database bernama '$db'. Gunakan database staging atau lokal."
    exit 1
  fi
done

echo "Runtime Mode        : ${MODE^^}"
echo "Target Admin/Teacher: $ADMIN_DB"
echo "Target Student      : $STUDENT_DB"
read -rp "Seeder hanya menambah/memperbarui data berprefix DLS-DEMO. Ketik 'SEED DEMO' untuk melanjutkan: " CONFIRM
if [[ "$CONFIRM" != "SEED DEMO" ]]; then
  echo "Seeder dibatalkan."
  exit 1
fi

DEMO_PASSWORD=""
cleanup() {
  unset SEED_DEMO SEED_DEMO_PASSWORD STUDENT_PASSWORD DEMO_PASSWORD
}
trap cleanup EXIT

read -rsp "Masukkan password khusus akun demo (12-72 byte UTF-8): " DEMO_PASSWORD
echo ""

BYTE_LEN="$(printf '%s' "$DEMO_PASSWORD" | LC_ALL=C wc -c | tr -d ' ')"
if [[ "$BYTE_LEN" -lt 12 || "$BYTE_LEN" -gt 72 ]]; then
  echo "ERROR: Password demo harus memiliki panjang 12-72 byte UTF-8."
  exit 1
fi

if [[ "$MODE" == "docker" ]]; then
  cd "$ROOT_DIR"
  echo "Menjalankan seeder Student (MySQL) via Docker..."
  if docker ps --format '{{.Names}}' | grep -qx 'denso-lms-student'; then
    docker exec -e SEED_DEMO_PASSWORD="$DEMO_PASSWORD" denso-lms-student php /app/NATIVE-LMS-Student/database/migrate.php seed
  else
    docker compose run --rm --no-deps -e SEED_DEMO_PASSWORD="$DEMO_PASSWORD" student php /app/NATIVE-LMS-Student/database/migrate.php seed
  fi

  echo "Menjalankan seeder Admin/Teacher/Reviewer (SQL Server) via Docker..."
  if docker ps --format '{{.Names}}' | grep -qx 'denso-lms-backend'; then
    docker exec -e SEED_DEMO_PASSWORD="$DEMO_PASSWORD" denso-lms-backend node /app/Backend-LMS-Admin-Teacher/database/migrate.js seed
  else
    docker compose run --rm --no-deps -e SEED_DEMO_PASSWORD="$DEMO_PASSWORD" backend node /app/Backend-LMS-Admin-Teacher/database/migrate.js seed
  fi
else
  echo "Menjalankan seeder Student (MySQL)..."
  (
    cd "$STUDENT"
    SEED_DEMO_PASSWORD="$DEMO_PASSWORD" php database/migrate.php seed
  )

  echo "Menjalankan seeder Admin/Teacher/Reviewer (SQL Server)..."
  (
    cd "$BACKEND"
    SEED_DEMO_PASSWORD="$DEMO_PASSWORD" npm run db:seed
  )
fi

echo "Seeder data dummy selesai. Data demo tersambung di SQL Server dan MySQL. Server tidak dijalankan."
