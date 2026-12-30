#!/usr/bin/env bash
# ============================================================================
# DENSO-LMS — Scheduled Automated Restore Verification Drill
# ----------------------------------------------------------------------------
# Fetches the latest encrypted offsite backups (or local vault fallback),
# validates SHA-256 checksums, decrypts AES-256-GCM envelopes, performs a live
# isolated restore drill on ephemeral DBs, verifies table counts, and cleans up.
# ============================================================================
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
read_env_var() {
  local file="$1" key="$2"
  [ -f "$file" ] || return 0
  (grep -E "^${key}=" "$file" || true) | tail -n 1 | cut -d= -f2- | tr -d "\"'\r"
}
SQL_DB_NAME="${SQL_DB_NAME:-$(read_env_var "${ROOT_DIR}/Backend-LMS-Admin-Teacher/.env" DB_NAME)}"
SQL_DB_NAME="${SQL_DB_NAME:-dls_admin}"
MYSQL_DB_NAME="${MYSQL_DB_NAME:-$(read_env_var "${ROOT_DIR}/NATIVE-LMS-Student/.env" DB_NAME)}"
MYSQL_DB_NAME="${MYSQL_DB_NAME:-dls_student}"
BACKUP_KEY_FROM_ENV="$(read_env_var "${ROOT_DIR}/Backend-LMS-Admin-Teacher/.env" BACKUP_ENCRYPTION_KEY)"
export BACKUP_ENCRYPTION_KEY="${BACKUP_ENCRYPTION_KEY:-${BACKUP_KEY_FROM_ENV:-$(read_env_var "${ROOT_DIR}/Backend-LMS-Admin-Teacher/.env" JWT_SECRET)}}"
export S3_ENDPOINT="${S3_ENDPOINT:-$(read_env_var "${ROOT_DIR}/Backend-LMS-Admin-Teacher/.env" S3_ENDPOINT)}"
export S3_BUCKET="${S3_BUCKET:-$(read_env_var "${ROOT_DIR}/Backend-LMS-Admin-Teacher/.env" S3_BUCKET)}"
export S3_ACCESS_KEY="${S3_ACCESS_KEY:-$(read_env_var "${ROOT_DIR}/Backend-LMS-Admin-Teacher/.env" S3_ACCESS_KEY)}"
export S3_SECRET_KEY="${S3_SECRET_KEY:-$(read_env_var "${ROOT_DIR}/Backend-LMS-Admin-Teacher/.env" S3_SECRET_KEY)}"

BACKUP_DIR="${BACKUP_LOCAL_DIR:-${ROOT_DIR}/deploy/backup/vault}"
REPORT_FILE="${BACKUP_DRILL_REPORT:-${ROOT_DIR}/deploy/backup/last-restore-drill.json}"
CRYPTO_CLI="${ROOT_DIR}/Backend-LMS-Admin-Teacher/scripts/offsite-backup.js"

SQLSERVER_CONTAINER="${SQLSERVER_CONTAINER:-denso-lms-sqlserver}"
MYSQL_CONTAINER="${MYSQL_CONTAINER:-denso-lms-mysql}"
SQL_SA_PASS="${MSSQL_SA_PASSWORD:-$(read_env_var "${ROOT_DIR}/Backend-LMS-Admin-Teacher/.env" DB_PASSWORD)}"
SQL_SA_PASS="${SQL_SA_PASS:-$(read_env_var "${ROOT_DIR}/.env" MSSQL_SA_PASSWORD)}"
SQL_SA_PASS="${SQL_SA_PASS:?MSSQL_SA_PASSWORD or Backend DB_PASSWORD must be configured}"
MYSQL_ROOT_PASS="${STUDENT_DB_PASSWORD:-$(read_env_var "${ROOT_DIR}/Backend-LMS-Admin-Teacher/.env" STUDENT_DB_PASSWORD)}"
MYSQL_ROOT_PASS="${MYSQL_ROOT_PASS:-$(read_env_var "${ROOT_DIR}/.env" STUDENT_DB_PASSWORD)}"
MYSQL_ROOT_PASS="${MYSQL_ROOT_PASS:?STUDENT_DB_PASSWORD must be configured}"
DRILL_ID="$(date -u +%Y%m%d%H%M%S)"
SQL_DRILL_DB="${SQL_DB_NAME}_drill_${DRILL_ID}"
MY_DRILL_DB="${MYSQL_DB_NAME}_drill_${DRILL_ID}"

TMP_WORK="$(mktemp -d)"
cleanup() {
  docker exec "${SQLSERVER_CONTAINER}" /opt/mssql-tools18/bin/sqlcmd \
    -S localhost -U sa -P "${SQL_SA_PASS}" -C -Q \
    "IF DB_ID('${SQL_DRILL_DB}') IS NOT NULL BEGIN ALTER DATABASE [${SQL_DRILL_DB}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [${SQL_DRILL_DB}]; END" >/dev/null 2>&1 || true
  docker exec "${SQLSERVER_CONTAINER}" rm -f "/var/opt/mssql/data/drill_${DRILL_ID}.bak" >/dev/null 2>&1 || true
  docker exec "${MYSQL_CONTAINER}" mariadb -u root "-p${MYSQL_ROOT_PASS}" -e \
    "DROP DATABASE IF EXISTS \`${MY_DRILL_DB}\`;" >/dev/null 2>&1 || true
  rm -rf "${TMP_WORK}"
}
trap cleanup EXIT

resolve_latest_archive() {
  local db_type="$1" out_enc="$2"
  local fetch_out
  fetch_out="$(node "${CRYPTO_CLI}" fetch-latest "${db_type}" "${out_enc}")"
  if echo "${fetch_out}" | grep -q '"downloaded":true'; then
    echo "${out_enc}"
    return
  fi
  local local_latest
  local_latest="$(ls -1t "${BACKUP_DIR}/${db_type}"/*.enc 2>/dev/null | head -n 1 || true)"
  if [ -z "${local_latest}" ]; then
    echo "No encrypted backup available for ${db_type}" >&2
    return 1
  fi
  cp "${local_latest}" "${out_enc}"
  [ -f "${local_latest}.sha256" ] && cp "${local_latest}.sha256" "${out_enc}.sha256"
  echo "${out_enc}"
}

# 1. SQL Server Decrypt, RESTORE VERIFYONLY & Isolated Restore Drill
SQL_ENC="$(resolve_latest_archive sqlserver "${TMP_WORK}/sql_latest.bak.gz.enc")"
node "${CRYPTO_CLI}" decrypt-file "${SQL_ENC}" "${TMP_WORK}/sql_latest.bak.gz" >/dev/null
gzip -dc "${TMP_WORK}/sql_latest.bak.gz" > "${TMP_WORK}/drill.bak"
docker cp "${TMP_WORK}/drill.bak" "${SQLSERVER_CONTAINER}:/var/opt/mssql/data/drill_${DRILL_ID}.bak"

docker exec "${SQLSERVER_CONTAINER}" /opt/mssql-tools18/bin/sqlcmd \
  -S localhost -U sa -P "${SQL_SA_PASS}" -C -b \
  -Q "RESTORE VERIFYONLY FROM DISK = N'/var/opt/mssql/data/drill_${DRILL_ID}.bak' WITH CHECKSUM;" >/dev/null

SQL_LOGICAL_DATA="$(docker exec "${SQLSERVER_CONTAINER}" /opt/mssql-tools18/bin/sqlcmd \
  -S localhost -U sa -P "${SQL_SA_PASS}" -C -h -1 -W -b \
  -Q "SET NOCOUNT ON; SELECT TOP 1 name FROM [${SQL_DB_NAME}].sys.database_files WHERE type = 0;" | tr -d '[:space:]')"
SQL_LOGICAL_LOG="$(docker exec "${SQLSERVER_CONTAINER}" /opt/mssql-tools18/bin/sqlcmd \
  -S localhost -U sa -P "${SQL_SA_PASS}" -C -h -1 -W -b \
  -Q "SET NOCOUNT ON; SELECT TOP 1 name FROM [${SQL_DB_NAME}].sys.database_files WHERE type = 1;" | tr -d '[:space:]')"

docker exec "${SQLSERVER_CONTAINER}" /opt/mssql-tools18/bin/sqlcmd \
  -S localhost -U sa -P "${SQL_SA_PASS}" -C -b \
  -Q "RESTORE DATABASE [${SQL_DRILL_DB}] FROM DISK = N'/var/opt/mssql/data/drill_${DRILL_ID}.bak' WITH MOVE '${SQL_LOGICAL_DATA}' TO '/var/opt/mssql/data/${SQL_DRILL_DB}.mdf', MOVE '${SQL_LOGICAL_LOG}' TO '/var/opt/mssql/data/${SQL_DRILL_DB}_log.ldf', REPLACE;" >/dev/null

SQL_TABLES="$(docker exec "${SQLSERVER_CONTAINER}" /opt/mssql-tools18/bin/sqlcmd \
  -S localhost -U sa -P "${SQL_SA_PASS}" -C -h -1 -W -b \
  -Q "SET NOCOUNT ON; SELECT COUNT(*) FROM [${SQL_DRILL_DB}].sys.tables;" | tr -d '[:space:]')"

# 2. MariaDB Decrypt & Isolated Restore Drill
MY_ENC="$(resolve_latest_archive mysql "${TMP_WORK}/mysql_latest.sql.gz.enc")"
node "${CRYPTO_CLI}" decrypt-file "${MY_ENC}" "${TMP_WORK}/mysql_latest.sql.gz" >/dev/null

docker exec "${MYSQL_CONTAINER}" mariadb -u root "-p${MYSQL_ROOT_PASS}" -e "CREATE DATABASE \`${MY_DRILL_DB}\`;"
gzip -dc "${TMP_WORK}/mysql_latest.sql.gz" | docker exec -i "${MYSQL_CONTAINER}" mariadb -u root "-p${MYSQL_ROOT_PASS}" "${MY_DRILL_DB}"

MY_TABLES="$(docker exec "${MYSQL_CONTAINER}" mariadb -u root "-p${MYSQL_ROOT_PASS}" -N -s -e \
  "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='${MY_DRILL_DB}';")"

if [ "${SQL_TABLES:-0}" -lt 5 ] || [ "${MY_TABLES:-0}" -lt 5 ]; then
  echo "Restore drill table verification failed (sql=${SQL_TABLES:-0}, mysql=${MY_TABLES:-0})" >&2
  exit 1
fi

printf '{"status":"passed","verifiedAt":"%s","sqlserverTables":%s,"mysqlTables":%s}\n' \
  "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "${SQL_TABLES}" "${MY_TABLES}" | tee "${REPORT_FILE}"
