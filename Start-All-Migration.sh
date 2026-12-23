#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND="$ROOT_DIR/Backend-LMS-Admin-Teacher"
STUDENT="$ROOT_DIR/NATIVE-LMS-Student"
MIGRATE_ADMIN_SCRIPT="$BACKEND/database/migrate.js"
MIGRATE_STUDENT_SCRIPT="$STUDENT/database/migrate.php"
INIT_SQLSERVER_SCRIPT="$BACKEND/database/init-sqlserver.js"
BACKEND_ENV="$BACKEND/.env"
STUDENT_ENV="$STUDENT/.env"

TARGET="all"
ACTION="up"
FORCE=false
MODE="auto"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --target|-t) TARGET="${2:-}"; shift 2 ;;
    --action|-a) ACTION="${2:-}"; shift 2 ;;
    --force|-f) FORCE=true; shift ;;
    --docker) MODE="docker"; shift ;;
    --local) MODE="local"; shift ;;
    -h|--help)
      echo "Usage: ./Start-All-Migration.sh [--target all|admin|student] [--action up|status] [--force] [--docker|--local]"
      exit 0
      ;;
    *)
      echo "ERROR: Argumen tidak dikenal: $1"
      exit 1
      ;;
  esac
done

case "$TARGET" in
  all|admin|student) ;;
  *) echo "ERROR: --target harus all, admin, atau student."; exit 1 ;;
esac

case "$ACTION" in
  up|status) ;;
  *) echo "ERROR: --action harus up atau status."; exit 1 ;;
esac

if [[ ! -f "$MIGRATE_SCRIPT" ]]; then
  echo "ERROR: Script migrasi tidak ditemukan di '$MIGRATE_SCRIPT'."
  exit 1
fi

if [[ ! -f "$BACKEND_ENV" ]]; then
  echo "ERROR: File konfigurasi backend tidak ditemukan. Buat Backend-LMS-Admin-Teacher/.env terlebih dahulu."
  exit 1
fi

if [[ "$MODE" == "auto" ]]; then
  if command -v docker >/dev/null 2>&1 && [[ -f "$ROOT_DIR/docker-compose.yml" ]] && ! command -v node >/dev/null 2>&1; then
    MODE="docker"
  elif command -v node >/dev/null 2>&1 && [[ -d "$BACKEND/node_modules" ]]; then
    MODE="local"
  elif command -v docker >/dev/null 2>&1 && [[ -f "$ROOT_DIR/docker-compose.yml" ]]; then
    MODE="docker"
  else
    echo "ERROR: Node.js tidak ditemukan di PATH dan Docker Compose tidak tersedia."
    exit 1
  fi
fi

read_dotenv_value() {
  local file="$1"
  local key="$2"
  if [[ ! -f "$file" ]]; then
    echo ""
    return
  fi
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

ADMIN_SERVER="$(read_dotenv_value "$BACKEND_ENV" DB_SERVER)"
ADMIN_PORT="$(read_dotenv_value "$BACKEND_ENV" DB_PORT)"
ADMIN_DATABASE="$(read_dotenv_value "$BACKEND_ENV" DB_NAME)"
ADMIN_USER="$(read_dotenv_value "$BACKEND_ENV" MIGRATION_DB_USER)"
[[ -z "$ADMIN_USER" ]] && ADMIN_USER="$(read_dotenv_value "$BACKEND_ENV" DB_USER)"
[[ -z "$ADMIN_SERVER" ]] && ADMIN_SERVER="localhost"
[[ -z "$ADMIN_PORT" ]] && ADMIN_PORT="1433"

BACKEND_STUDENT_DB="$(read_dotenv_value "$BACKEND_ENV" STUDENT_DB_NAME)"
BACKEND_STUDENT_HOST="$(read_dotenv_value "$BACKEND_ENV" STUDENT_DB_HOST)"
BACKEND_STUDENT_PORT="$(read_dotenv_value "$BACKEND_ENV" STUDENT_DB_PORT)"
BACKEND_STUDENT_USER="$(read_dotenv_value "$BACKEND_ENV" MIGRATION_STUDENT_DB_USER)"
[[ -z "$BACKEND_STUDENT_USER" ]] && BACKEND_STUDENT_USER="$(read_dotenv_value "$BACKEND_ENV" STUDENT_DB_USER)"
[[ -z "$BACKEND_STUDENT_DB" ]] && BACKEND_STUDENT_DB="dls_student"
[[ -z "$BACKEND_STUDENT_HOST" ]] && BACKEND_STUDENT_HOST="127.0.0.1"
[[ -z "$BACKEND_STUDENT_PORT" ]] && BACKEND_STUDENT_PORT="3306"

if [[ "$TARGET" == "all" || "$TARGET" == "admin" ]]; then
  if [[ -z "$ADMIN_DATABASE" ]]; then
    echo "ERROR: Isi DB_NAME pada Backend-LMS-Admin-Teacher/.env sebelum menjalankan migrasi SQL Server."
    exit 1
  fi
fi

if [[ "$TARGET" == "all" || "$TARGET" == "student" ]]; then
  if [[ -f "$STUDENT_ENV" ]]; then
    STUDENT_DB="$(read_dotenv_value "$STUDENT_ENV" DB_NAME)"
    STUDENT_HOST="$(read_dotenv_value "$STUDENT_ENV" DB_HOST)"
    STUDENT_PORT="$(read_dotenv_value "$STUDENT_ENV" DB_PORT)"
    [[ -z "$STUDENT_DB" ]] && STUDENT_DB="dls_student"
    [[ -z "$STUDENT_HOST" ]] && STUDENT_HOST="127.0.0.1"
    [[ -z "$STUDENT_PORT" ]] && STUDENT_PORT="3306"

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
  fi
fi

IS_PRODUCTION=false
for db in "$ADMIN_DATABASE" "$BACKEND_STUDENT_DB"; do
  if echo "$db" | grep -iqE '(^|[_-])(prod|production|live)([_-]|$)'; then
    IS_PRODUCTION=true
    echo "WARNING: Target database '$db' terindikasi sebagai lingkungan PRODUCTION."
  fi
done

run_migrate() {
  local subcmd="$1"
  local tgt="$2"
  local admin_cmd="migrate"
  local student_cmd="migrate"
  if [[ "$subcmd" == "status" ]]; then
    admin_cmd="status"; student_cmd="status"
  elif [[ "$subcmd" == "fresh" ]]; then
    admin_cmd="migrate:fresh"; student_cmd="migrate:fresh"
  fi
  if [[ "$MODE" == "docker" ]]; then
    cd "$ROOT_DIR"
    if [[ "$tgt" == "all" || "$tgt" == "student" ]]; then
      if docker ps --format '{{.Names}}' | grep -qx 'denso-lms-student'; then
        docker exec denso-lms-student php /app/NATIVE-LMS-Student/database/migrate.php "$student_cmd"
      else
        docker compose run --rm --no-deps student php /app/NATIVE-LMS-Student/database/migrate.php "$student_cmd"
      fi
    fi
    if [[ "$tgt" == "all" || "$tgt" == "admin" ]]; then
      if docker ps --format '{{.Names}}' | grep -qx 'denso-lms-backend'; then
        docker exec denso-lms-backend node /app/Backend-LMS-Admin-Teacher/database/migrate.js "$admin_cmd"
      else
        docker compose run --rm --no-deps backend node /app/Backend-LMS-Admin-Teacher/database/migrate.js "$admin_cmd"
      fi
    fi
  else
    if [[ "$tgt" == "all" || "$tgt" == "student" ]]; then
      (cd "$STUDENT" && php "$MIGRATE_STUDENT_SCRIPT" "$student_cmd")
    fi
    if [[ "$tgt" == "all" || "$tgt" == "admin" ]]; then
      (cd "$BACKEND" && node "$MIGRATE_ADMIN_SCRIPT" "$admin_cmd")
    fi
  fi
}

bootstrap_sqlserver() {
  if [[ "$TARGET" != "all" && "$TARGET" != "admin" ]]; then
    return 0
  fi
  if [[ "$IS_PRODUCTION" == true ]]; then
    return 0
  fi

  echo "Memastikan database dan user SQL Server sudah siap..."
  if [[ "$MODE" == "docker" ]]; then
    cd "$ROOT_DIR"
    docker compose up -d sqlserver >/dev/null
    docker compose run --rm sqlserver-init
  elif [[ -f "$INIT_SQLSERVER_SCRIPT" ]]; then
    cd "$ROOT_DIR"
    node "$INIT_SQLSERVER_SCRIPT"
  fi
  echo ""
}

bootstrap_mysql() {
  if [[ "$TARGET" != "all" && "$TARGET" != "student" ]]; then
    return 0
  fi
  if [[ "$IS_PRODUCTION" == true ]]; then
    return 0
  fi

  echo "Database MySQL student dikelola oleh NATIVE-LMS-Student/database/init-mysql.sql dan migrate.php."
  echo ""
}

echo "=================================================="
echo "          DENSO LMS DATABASE MIGRATION            "
echo "=================================================="
echo "Runtime Mode  : ${MODE^^}"
echo "Mode Eksekusi : ${ACTION^^}"
echo "Target Schema : ${TARGET^^}"
if [[ "$TARGET" == "all" || "$TARGET" == "admin" ]]; then
  echo "Target Admin/Teacher (SQL Server) : ${ADMIN_SERVER}:${ADMIN_PORT} / ${ADMIN_DATABASE} (User: ${ADMIN_USER})"
fi
if [[ "$TARGET" == "all" || "$TARGET" == "student" ]]; then
  echo "Target Student (MySQL)            : ${BACKEND_STUDENT_HOST}:${BACKEND_STUDENT_PORT} / ${BACKEND_STUDENT_DB} (User: ${BACKEND_STUDENT_USER})"
fi
echo "--------------------------------------------------"

bootstrap_sqlserver
bootstrap_mysql

echo "Memeriksa status migrasi saat ini ($TARGET)..."
echo ""
run_migrate status "$TARGET"

if [[ "$ACTION" == "status" ]]; then
  echo ""
  echo "Pemeriksaan status selesai."
  exit 0
fi

echo ""
if [[ "$FORCE" != true ]]; then
  if [[ "$IS_PRODUCTION" == true ]]; then
    read -rp "PERINGATAN: Database production terdeteksi! Ketik 'MIGRATE PRODUCTION' untuk melanjutkan: " CONFIRM
    if [[ "$CONFIRM" != "MIGRATE PRODUCTION" ]]; then
      echo "Migrasi production dibatalkan oleh pengguna."
      exit 1
    fi
  else
    read -rp "Ketik 'MIGRATE' untuk menjalankan migrasi $TARGET (atau Enter/Ctrl+C untuk batal): " CONFIRM
    if [[ "$CONFIRM" != "MIGRATE" ]]; then
      echo "Migrasi dibatalkan oleh pengguna."
      exit 1
    fi
  fi
fi

echo ""
echo "Menjalankan migrasi database ($TARGET)..."
run_migrate up "$TARGET"

echo ""
echo "--------------------------------------------------"
echo "Status akhir migrasi ($TARGET):"
run_migrate status "$TARGET"

echo ""
echo "=================================================="
echo " Migrasi skema database berhasil diselesaikan!    "
echo " Semua riwayat tersimpan di tabel schema_migrations."
echo "=================================================="
