#!/usr/bin/env bash
set -euo pipefail

# ============================================================================
# DENSO-LMS — Hybrid Cloud (Student) <-> Local (Admin/Backend) Config Generator
# ----------------------------------------------------------------------------
# Menghasilkan pasangan file konfigurasi siap pakai di deploy/generated/ agar
# secret JWT, password database, CORS origin, runtime URL, dan pengaturan DB
# antara server Lokal dan Cloud/VPS selalu sinkron 100%.
# ============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
OUT_DIR="${REPO_ROOT}/deploy/generated"

MODE=""
VPS_IP=""
DOMAIN_BASE=""
CF_DOMAIN=""
STUDENT_HOST_OVERRIDE=""
API_HOST_OVERRIDE=""
ADMIN_HOST_OVERRIDE=""
SAME_HOST="false"
CLOUD_IP=""
LOCAL_IP=""
CADDY_EMAIL="admin@example.com"
STUDENT_PORT="8082"
BACKEND_PORT="3001"
FRONTEND_PORT="5173"
TUNNEL_MYSQL_PORT="13306"
LOCAL_MYSQL_HOST="host.docker.internal"

usage() {
  cat <<'EOF'
Penggunaan:
  Mode 1 — Pakai IP Server VPS Cloud + HTTPS otomatis (sslip.io + Caddy + SSH Tunnel):
    ./deploy/scripts/setup-hybrid-env.sh --vps-ip <IP_VPS_CLOUD> [--caddy-email admin@anda.com]

  Mode 2 — Pakai Domain Sendiri + HTTPS (Caddy/Nginx + SSH Tunnel atau WireGuard):
    ./deploy/scripts/setup-hybrid-env.sh --domain <domainanda.com> [--caddy-email admin@anda.com]

  Mode 3 — Pakai IP Langsung HTTP (WireGuard VPN / LAN intranet tanpa domain/HTTPS):
    ./deploy/scripts/setup-hybrid-env.sh --direct-http --cloud-ip <IP_CLOUD> --local-ip <IP_LOKAL>

  Mode 4 — Pakai Cloudflare Tunnel (mis. dimaserlan.my.id, default Student di root domain):
    ./deploy/scripts/setup-hybrid-env.sh --cloudflare-domain dimaserlan.my.id [--same-host]

Opsi tambahan:
  --student-host <host>  Hostname Student (default Mode 4: <cloudflare-domain>, mis. dimaserlan.my.id)
  --api-host <host>      Hostname API Backend (default: api.<domain>)
  --admin-host <host>    Hostname Frontend Admin (default: admin.<domain>)
  --same-host            Set koneksi internal Docker lokal (mysql:3306 & backend:3001)
                         untuk pengujian all-in-one dengan Cloudflare Tunnel di 1 PC/server
  --mysql-host <host>    Host MySQL yang dihubungi Backend Lokal
                         (default Mode 1/2: host.docker.internal, Mode 3: <IP_CLOUD>)
  --mysql-port <port>    Port MySQL tujuan Backend Lokal (default Mode 1/2: 13306, Mode 3: 3306)
  --backend-on-host      Set mysql-host ke 127.0.0.1 jika Backend Lokal jalan langsung di host (tanpa Docker)
  --out-dir <path>       Direktori output file hasil generate (default: deploy/generated)
  -h, --help             Tampilkan bantuan ini
EOF
}

CUSTOM_MYSQL_HOST=""
CUSTOM_MYSQL_PORT=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --vps-ip) MODE="sslip"; VPS_IP="$2"; shift 2 ;;
    --domain) MODE="domain"; DOMAIN_BASE="$2"; shift 2 ;;
    --cloudflare-domain) MODE="cloudflare"; CF_DOMAIN="$2"; shift 2 ;;
    --student-host) STUDENT_HOST_OVERRIDE="$2"; shift 2 ;;
    --api-host) API_HOST_OVERRIDE="$2"; shift 2 ;;
    --admin-host) ADMIN_HOST_OVERRIDE="$2"; shift 2 ;;
    --same-host) SAME_HOST="true"; shift ;;
    --direct-http) MODE="direct-http"; shift ;;
    --cloud-ip) CLOUD_IP="$2"; shift 2 ;;
    --local-ip) LOCAL_IP="$2"; shift 2 ;;
    --caddy-email) CADDY_EMAIL="$2"; shift 2 ;;
    --mysql-host) CUSTOM_MYSQL_HOST="$2"; shift 2 ;;
    --mysql-port) CUSTOM_MYSQL_PORT="$2"; shift 2 ;;
    --backend-on-host) CUSTOM_MYSQL_HOST="127.0.0.1"; shift ;;
    --student-port) STUDENT_PORT="$2"; shift 2 ;;
    --backend-port) BACKEND_PORT="$2"; shift 2 ;;
    --frontend-port) FRONTEND_PORT="$2"; shift 2 ;;
    --out-dir) OUT_DIR="$2"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Argumen tidak dikenal: $1" >&2; usage; exit 1 ;;
  esac
done

if [[ -z "$MODE" ]]; then
  echo "Error: pilih salah satu mode (--vps-ip, --domain, --cloudflare-domain, atau --direct-http)." >&2
  usage
  exit 1
fi

gen_hex() {
  local bytes="${1:-32}"
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex "$bytes"
  else
    python3 -c "import secrets; print(secrets.token_hex($bytes))"
  fi
}

CLOUD_BASE_HOST=""
APP_ENV_VALUE="production"
NODE_ENV_VALUE="production"
COOKIE_DOMAIN=""
STUDENT_URL=""
API_BASE_URL=""
INTERNAL_API_URL=""
FRONTEND_URL=""
STUDENT_DB_SSL="false"
STUDENT_HTTP_BIND="127.0.0.1:${STUDENT_PORT}"
STUDENT_MYSQL_BIND="127.0.0.1:3306"
EXTRA_CORS=""
EXTRA_STUDENT_ORIGINS=""

case "$MODE" in
  sslip)
    if [[ -z "$VPS_IP" ]]; then
      echo "Error: --vps-ip tidak boleh kosong." >&2; exit 1
    fi
    CLOUD_BASE_HOST="${VPS_IP}.sslip.io"
    STUDENT_URL="https://student.${CLOUD_BASE_HOST}"
    API_BASE_URL="https://api.${CLOUD_BASE_HOST}/api/v1"
    INTERNAL_API_URL="${API_BASE_URL}"
    FRONTEND_URL="https://admin.${CLOUD_BASE_HOST}"
    COOKIE_DOMAIN=".${CLOUD_BASE_HOST}"
    EXTRA_CORS="http://127.0.0.1:${FRONTEND_PORT},http://localhost:${FRONTEND_PORT}"
    ;;
  domain)
    if [[ -z "$DOMAIN_BASE" ]]; then
      echo "Error: --domain tidak boleh kosong." >&2; exit 1
    fi
    CLOUD_BASE_HOST="${DOMAIN_BASE}"
    STUDENT_URL="https://student.${CLOUD_BASE_HOST}"
    API_BASE_URL="https://api.${CLOUD_BASE_HOST}/api/v1"
    INTERNAL_API_URL="${API_BASE_URL}"
    FRONTEND_URL="https://admin.${CLOUD_BASE_HOST}"
    COOKIE_DOMAIN=".${CLOUD_BASE_HOST}"
    EXTRA_CORS="http://127.0.0.1:${FRONTEND_PORT},http://localhost:${FRONTEND_PORT}"
    ;;
  cloudflare)
    if [[ -z "$CF_DOMAIN" ]]; then
      echo "Error: --cloudflare-domain tidak boleh kosong." >&2; exit 1
    fi
    CLOUD_BASE_HOST="${CF_DOMAIN}"
    ST_HOST="${STUDENT_HOST_OVERRIDE:-${CF_DOMAIN}}"
    API_HOST="${API_HOST_OVERRIDE:-api.${CF_DOMAIN}}"
    ADMIN_HOST="${ADMIN_HOST_OVERRIDE:-admin.${CF_DOMAIN}}"
    STUDENT_URL="https://${ST_HOST}"
    API_BASE_URL="https://${API_HOST}/api/v1"
    FRONTEND_URL="https://${ADMIN_HOST}"
    COOKIE_DOMAIN=".${CF_DOMAIN}"
    EXTRA_CORS="http://127.0.0.1:${FRONTEND_PORT},http://localhost:${FRONTEND_PORT},http://127.0.0.1:${STUDENT_PORT}"
    EXTRA_STUDENT_ORIGINS="http://127.0.0.1:${STUDENT_PORT},http://localhost:${STUDENT_PORT},http://127.0.0.1:${FRONTEND_PORT}"
    if [[ "$SAME_HOST" == "true" ]]; then
      INTERNAL_API_URL="http://backend:${BACKEND_PORT}/api/v1"
      LOCAL_MYSQL_HOST="mysql"
      TUNNEL_MYSQL_PORT="3306"
    else
      INTERNAL_API_URL="${API_BASE_URL}"
    fi
    ;;
  direct-http)
    if [[ -z "$CLOUD_IP" || -z "$LOCAL_IP" ]]; then
      echo "Error: --direct-http membutuhkan --cloud-ip dan --local-ip." >&2; exit 1
    fi
    APP_ENV_VALUE="development"
    NODE_ENV_VALUE="development"
    STUDENT_URL="http://${CLOUD_IP}:${STUDENT_PORT}"
    API_BASE_URL="http://${LOCAL_IP}:${BACKEND_PORT}/api/v1"
    INTERNAL_API_URL="${API_BASE_URL}"
    FRONTEND_URL="http://${LOCAL_IP}:${FRONTEND_PORT}"
    COOKIE_DOMAIN=""
    LOCAL_MYSQL_HOST="${CLOUD_IP}"
    TUNNEL_MYSQL_PORT="3306"
    STUDENT_HTTP_BIND="0.0.0.0:${STUDENT_PORT}"
    STUDENT_MYSQL_BIND="${CLOUD_IP}:3306"
    EXTRA_CORS="http://127.0.0.1:${FRONTEND_PORT},http://localhost:${FRONTEND_PORT},http://127.0.0.1:${STUDENT_PORT}"
    ;;
esac

if [[ -n "$CUSTOM_MYSQL_HOST" ]]; then LOCAL_MYSQL_HOST="$CUSTOM_MYSQL_HOST"; fi
if [[ -n "$CUSTOM_MYSQL_PORT" ]]; then TUNNEL_MYSQL_PORT="$CUSTOM_MYSQL_PORT"; fi

SHARED_JWT_SECRET="$(gen_hex 32)"
STUDENT_DB_PASS="DlsMysql_$(gen_hex 12)"
MSSQL_SA_PASS="DensoMssql!$(gen_hex 10)"
MAIL_PASSWORD_PLACEHOLDER="GantiDenganAppPasswordSmtpJikaDipakai"

mkdir -p "$OUT_DIR"

cat > "${OUT_DIR}/cloud-student.env" <<EOF
# Copy ke NATIVE-LMS-Student/.env pada server Cloud (${MODE})
APP_ENV=${APP_ENV_VALUE}
APP_URL=${STUDENT_URL}

DB_HOST=mysql
DB_PORT=3306
DB_NAME=dls_student
DB_USER=root
DB_PASSWORD=${STUDENT_DB_PASS}
DB_SSL=false
DB_SSL_VERIFY=true
DB_SSL_CA=

SESSION_NAME=DLS_STUDENT
SSO_API_URL=${API_BASE_URL}
SSO_INTERNAL_API_URL=${INTERNAL_API_URL}
SSO_JWT_SECRET=${SHARED_JWT_SECRET}
SSO_JWT_ISSUER=dls-admin-teacher-api
SSO_JWT_AUDIENCE=dls-admin-teacher-web
SSO_COOKIE_NAME=dls_sso
SSO_COOKIE_DOMAIN=${COOKIE_DOMAIN}
SSO_FRONTEND_URL=${FRONTEND_URL}
APP_EXTRA_ORIGINS=${EXTRA_STUDENT_ORIGINS}
EOF

cat > "${OUT_DIR}/cloud-compose.env" <<EOF
# Dipakai oleh docker compose pada server Cloud:
#   docker compose --env-file deploy/generated/cloud-compose.env -f deploy/docker-compose.cloud-student.yml --profile https-proxy up -d --build
STUDENT_DB_PASSWORD=${STUDENT_DB_PASS}
STUDENT_DB_NAME=dls_student
STUDENT_MYSQL_BIND=${STUDENT_MYSQL_BIND}
STUDENT_HTTP_BIND=${STUDENT_HTTP_BIND}
CLOUD_BASE_HOST=${CLOUD_BASE_HOST}
CADDY_EMAIL=${CADDY_EMAIL}
STUDENT_PORT=${STUDENT_PORT}
LOCAL_BACKEND_TUNNEL_PORT=13001
LOCAL_FRONTEND_TUNNEL_PORT=15173
EOF

cat > "${OUT_DIR}/local-backend.env" <<EOF
# Copy ke Backend-LMS-Admin-Teacher/.env pada PC/server Lokal (${MODE})
NODE_ENV=${NODE_ENV_VALUE}
PORT=${BACKEND_PORT}
FRONTEND_ORIGIN=${FRONTEND_URL}
REVIEW_PORTAL_URL=${FRONTEND_URL}
STUDENT_APP_URL=${STUDENT_URL}
STUDENT_PUBLIC_API_URL=${API_BASE_URL}
CORS_EXTRA_ORIGINS=${EXTRA_CORS}
STUDENT_AUTH_ENABLED=true
STUDENT_SYNC_ENABLED=true
TRUST_PROXY_HOPS=1

JWT_SECRET=${SHARED_JWT_SECRET}
JWT_ISSUER=dls-admin-teacher-api
JWT_AUDIENCE=dls-admin-teacher-web
JWT_TTL=15m
SSO_COOKIE_NAME=dls_sso
SSO_COOKIE_DOMAIN=${COOKIE_DOMAIN}

DB_SERVER=sqlserver
DB_PORT=1433
DB_NAME=DX_LMS_AdminTeacher
DB_USER=sa
DB_PASSWORD=${MSSQL_SA_PASS}
DB_ENCRYPT=true
DB_TRUST_SERVER_CERTIFICATE=false

STUDENT_DB_HOST=${LOCAL_MYSQL_HOST}
STUDENT_DB_PORT=${TUNNEL_MYSQL_PORT}
STUDENT_DB_NAME=dls_student
STUDENT_DB_USER=root
STUDENT_DB_PASSWORD=${STUDENT_DB_PASS}
STUDENT_DB_SSL=${STUDENT_DB_SSL}
STUDENT_DB_SSL_REJECT_UNAUTHORIZED=true
STUDENT_DB_SSL_CA=
STUDENT_SYNC_INTERVAL_MS=60000

SMTP_HOST=
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=
SMTP_PASSWORD=${MAIL_PASSWORD_PLACEHOLDER}
SMTP_FROM=lms@example.com
EOF

cat > "${OUT_DIR}/local-compose.env" <<EOF
# Dipakai oleh docker compose pada PC/server Lokal:
#   docker compose --env-file deploy/generated/local-compose.env -f deploy/docker-compose.local-admin.yml up -d --build
MSSQL_SA_PASSWORD=${MSSQL_SA_PASS}
# Isi token di bawah hanya jika memakai --profile tunnel (Cloudflare Tunnel alih-alih SSH tunnel):
# CLOUDFLARED_TOKEN=
EOF

cat > "${OUT_DIR}/local-frontend-runtime-env.js" <<EOF
// Copy ke Frontend-LMS-Admin-Teacher/public/runtime-env.js pada PC/server Lokal
window.__DLS_API_BASE_URL__ = '${API_BASE_URL}';
EOF

chmod 600 "${OUT_DIR}/cloud-student.env" "${OUT_DIR}/cloud-compose.env" "${OUT_DIR}/local-backend.env" "${OUT_DIR}/local-compose.env"

echo "Konfigurasi berhasil dibuat di: ${OUT_DIR}"
echo "  1. Cloud Student (.env)       : ${OUT_DIR}/cloud-student.env"
echo "  2. Cloud Compose (.env)       : ${OUT_DIR}/cloud-compose.env"
echo "  3. Local Backend (.env)       : ${OUT_DIR}/local-backend.env"
echo "  4. Local Compose (.env)       : ${OUT_DIR}/local-compose.env"
echo "  5. Local Frontend runtime-env : ${OUT_DIR}/local-frontend-runtime-env.js"
echo ""
echo "Ringkasan URL (${MODE}):"
echo "  Student URL  : ${STUDENT_URL}"
echo "  Backend API  : ${API_BASE_URL}"
echo "  Frontend URL : ${FRONTEND_URL}"
echo "  MySQL Sync   : ${LOCAL_MYSQL_HOST}:${TUNNEL_MYSQL_PORT}"
