#!/bin/sh
set -eu

ENV_FILE="${ENV_FILE:-/init/backend.env}"
SQL_FILE="${SQL_FILE:-/init/init-sqlserver.sql}"
SQLSERVER_HOST="${SQLSERVER_HOST:-sqlserver}"
SQLSERVER_PORT="${SQLSERVER_PORT:-1433}"

read_dotenv_value() {
  file="$1"
  key="$2"
  if [ ! -f "$file" ]; then
    return 0
  fi
  line="$(grep -E "^[[:space:]]*${key}[[:space:]]*=" "$file" | tail -n 1 || true)"
  if [ -z "$line" ]; then
    return 0
  fi
  val="${line#*=}"
  printf '%s' "$val" | tr -d '\r' | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e "s/^[\"']//" -e "s/[\"']$//"
}

DB_NAME="${DB_NAME:-$(read_dotenv_value "$ENV_FILE" DB_NAME)}"
DB_USER="${DB_USER:-$(read_dotenv_value "$ENV_FILE" DB_USER)}"
DB_PASSWORD="${DB_PASSWORD:-$(read_dotenv_value "$ENV_FILE" DB_PASSWORD)}"
MIGRATION_DB_USER="${MIGRATION_DB_USER:-$(read_dotenv_value "$ENV_FILE" MIGRATION_DB_USER)}"
MIGRATION_DB_PASSWORD="${MIGRATION_DB_PASSWORD:-$(read_dotenv_value "$ENV_FILE" MIGRATION_DB_PASSWORD)}"

DB_NAME="${DB_NAME:-DX_LMS_AdminTeacher}"
MIGRATION_DB_USER="${MIGRATION_DB_USER:-$DB_USER}"
MIGRATION_DB_PASSWORD="${MIGRATION_DB_PASSWORD:-$DB_PASSWORD}"

if [ -z "${MSSQL_SA_PASSWORD:-}" ]; then
  echo "ERROR: MSSQL_SA_PASSWORD is required for SQL Server initialization." >&2
  exit 1
fi

echo "Initializing SQL Server database '${DB_NAME}' and logins on ${SQLSERVER_HOST}:${SQLSERVER_PORT}..."
/opt/mssql-tools18/bin/sqlcmd \
  -S "${SQLSERVER_HOST},${SQLSERVER_PORT}" \
  -U sa \
  -P "${MSSQL_SA_PASSWORD}" \
  -C -b \
  -v DB_NAME="${DB_NAME}" \
  -v APP_USER="${DB_USER}" \
  -v APP_PASSWORD="${DB_PASSWORD}" \
  -v MIGRATOR_USER="${MIGRATION_DB_USER}" \
  -v MIGRATOR_PASSWORD="${MIGRATION_DB_PASSWORD}" \
  -i "${SQL_FILE}"

echo "SQL Server bootstrap completed for '${DB_NAME}'."

