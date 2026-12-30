#!/usr/bin/env bash
# ============================================================================
# DENSO-LMS — Automated Encrypted Offsite Database Backup (SQL Server + MariaDB)
# ----------------------------------------------------------------------------
# Creates verified backups, compresses with gzip, encrypts with AES-256-GCM,
# generates SHA-256 manifests, uploads to S3/MinIO/R2 when configured, and
# enforces local retention.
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
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"

SQLSERVER_CONTAINER="${SQLSERVER_CONTAINER:-denso-lms-sqlserver}"
MYSQL_CONTAINER="${MYSQL_CONTAINER:-denso-lms-mysql}"
SQL_SA_PASS="${MSSQL_SA_PASSWORD:-$(read_env_var "${ROOT_DIR}/Backend-LMS-Admin-Teacher/.env" DB_PASSWORD)}"
SQL_SA_PASS="${SQL_SA_PASS:-$(read_env_var "${ROOT_DIR}/.env" MSSQL_SA_PASSWORD)}"
SQL_SA_PASS="${SQL_SA_PASS:?MSSQL_SA_PASSWORD or Backend DB_PASSWORD must be configured}"
MYSQL_ROOT_PASS="${STUDENT_DB_PASSWORD:-$(read_env_var "${ROOT_DIR}/Backend-LMS-Admin-Teacher/.env" STUDENT_DB_PASSWORD)}"
MYSQL_ROOT_PASS="${MYSQL_ROOT_PASS:-$(read_env_var "${ROOT_DIR}/.env" STUDENT_DB_PASSWORD)}"
MYSQL_ROOT_PASS="${MYSQL_ROOT_PASS:?STUDENT_DB_PASSWORD must be configured}"
CRYPTO_CLI="${ROOT_DIR}/Backend-LMS-Admin-Teacher/scripts/offsite-backup.js"

log_json() {
  local level="$1" msg="$2"
  printf '{"timestamp":"%s","service":"denso-lms-backup","level":"%s","message":"%s"}\n' \
    "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$level" "$msg"
}

notify_webhook() {
  local status="$1" detail="$2"
  if [ -n "${BACKUP_WEBHOOK_URL:-}" ]; then
    curl -fsS -X POST -H 'Content-Type: application/json' \
      -d "{\"service\":\"denso-lms-backup\",\"status\":\"${status}\",\"detail\":\"${detail}\",\"timestamp\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\"}" \
      "${BACKUP_WEBHOOK_URL}" >/dev/null || true
  fi
}

mkdir -p "${BACKUP_DIR}/sqlserver" "${BACKUP_DIR}/mysql"
TMP_WORK="$(mktemp -d)"
trap 'rm -rf "${TMP_WORK}"' EXIT

log_json "INFO" "Starting encrypted offsite backup run ${TIMESTAMP}"

# 1. SQL Server full consistent compressed backup + checksum
SQL_BAK_NAME="${SQL_DB_NAME}-${TIMESTAMP}.bak"
SQL_RAW_LOCAL="${TMP_WORK}/${SQL_BAK_NAME}"
SQL_ENC_LOCAL="${BACKUP_DIR}/sqlserver/${SQL_BAK_NAME}.gz.enc"

docker exec "${SQLSERVER_CONTAINER}" /opt/mssql-tools18/bin/sqlcmd \
  -S localhost -U sa -P "${SQL_SA_PASS}" -C -b \
  -Q "BACKUP DATABASE [${SQL_DB_NAME}] TO DISK = N'/var/opt/mssql/data/${SQL_BAK_NAME}' WITH COPY_ONLY, CHECKSUM, INIT, STATS = 50;"
docker cp "${SQLSERVER_CONTAINER}:/var/opt/mssql/data/${SQL_BAK_NAME}" "${SQL_RAW_LOCAL}"
docker exec "${SQLSERVER_CONTAINER}" rm -f "/var/opt/mssql/data/${SQL_BAK_NAME}"
gzip -9 -c "${SQL_RAW_LOCAL}" > "${SQL_RAW_LOCAL}.gz"
node "${CRYPTO_CLI}" encrypt-file "${SQL_RAW_LOCAL}.gz" "${SQL_ENC_LOCAL}" >/dev/null
chmod 644 "${SQL_ENC_LOCAL}" "${SQL_ENC_LOCAL}.sha256" 2>/dev/null || true
node "${CRYPTO_CLI}" upload "${SQL_ENC_LOCAL}" sqlserver >/dev/null
log_json "INFO" "SQL Server backup encrypted & archived: $(basename "${SQL_ENC_LOCAL}")"

# 2. MariaDB / MySQL transactional dump with routines & triggers
MY_SQL_NAME="${MYSQL_DB_NAME}-${TIMESTAMP}.sql"
MY_GZ_LOCAL="${TMP_WORK}/${MY_SQL_NAME}.gz"
MY_ENC_LOCAL="${BACKUP_DIR}/mysql/${MY_SQL_NAME}.gz.enc"

docker exec "${MYSQL_CONTAINER}" mariadb-dump \
  -u root "-p${MYSQL_ROOT_PASS}" \
  --single-transaction --routines --triggers --events \
  "${MYSQL_DB_NAME}" | gzip -9 > "${MY_GZ_LOCAL}"
node "${CRYPTO_CLI}" encrypt-file "${MY_GZ_LOCAL}" "${MY_ENC_LOCAL}" >/dev/null
chmod 644 "${MY_ENC_LOCAL}" "${MY_ENC_LOCAL}.sha256" 2>/dev/null || true
node "${CRYPTO_CLI}" upload "${MY_ENC_LOCAL}" mysql >/dev/null
log_json "INFO" "MariaDB backup encrypted & archived: $(basename "${MY_ENC_LOCAL}")"

# 3. Retention cleanup
node "${CRYPTO_CLI}" prune "${BACKUP_DIR}/sqlserver" "${RETENTION_DAYS}" >/dev/null
node "${CRYPTO_CLI}" prune "${BACKUP_DIR}/mysql" "${RETENTION_DAYS}" >/dev/null

notify_webhook "success" "Offsite encrypted backup completed for ${SQL_DB_NAME} & ${MYSQL_DB_NAME}"
log_json "INFO" "Offsite backup completed cleanly"
