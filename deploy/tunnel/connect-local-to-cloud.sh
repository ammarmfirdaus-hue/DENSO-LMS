#!/usr/bin/env bash
set -euo pipefail

# ============================================================================
# DENSO-LMS — Persistent SSH Two-Way Tunnel (Local PC/Server <-> Cloud VPS)
# ----------------------------------------------------------------------------
# Menghubungkan stack Lokal (Backend :3001, Frontend :5173, SQL Server) dengan
# stack Cloud (Student :8082, MariaDB :3306) hanya bermodalkan akses SSH ke IP
# VPS Cloud — tanpa perlu IP publik di PC/server Lokal atau membuka port 3306
# ke internet publik.
#
# Jalur yang dibuka:
#   1. Forward (-L): Lokal 127.0.0.1:13306 (+ Docker bridge IP bila --for-docker)
#                    -> Cloud VPS 127.0.0.1:3306 (untuk Backend student-sync)
#   2. Reverse (-R): Cloud VPS 127.0.0.1:13001 -> Lokal 127.0.0.1:3001 (Backend)
#   3. Reverse (-R): Cloud VPS 127.0.0.1:15173 -> Lokal 127.0.0.1:5173 (Frontend)
# ============================================================================

VPS_HOST="${VPS_HOST:-}"
VPS_USER="${VPS_USER:-root}"
VPS_SSH_PORT="${VPS_SSH_PORT:-22}"
VPS_SSH_KEY="${VPS_SSH_KEY:-}"
LOCAL_MYSQL_PORT="${LOCAL_MYSQL_PORT:-13306}"
REMOTE_MYSQL_PORT="${REMOTE_MYSQL_PORT:-3306}"
REMOTE_BACKEND_PORT="${REMOTE_BACKEND_PORT:-13001}"
LOCAL_BACKEND_PORT="${LOCAL_BACKEND_PORT:-3001}"
REMOTE_FRONTEND_PORT="${REMOTE_FRONTEND_PORT:-15173}"
LOCAL_FRONTEND_PORT="${LOCAL_FRONTEND_PORT:-5173}"
FOR_DOCKER="false"
DOCKER_GATEWAY_IP=""
INCLUDE_FRONTEND="true"
RUN_ONCE="false"

usage() {
  cat <<'EOF'
Penggunaan:
  ./deploy/tunnel/connect-local-to-cloud.sh --vps-ip <IP_OR_HOST> [opsi]

Opsi:
  --vps-ip <ip/host>          IP publik atau hostname VPS Cloud (wajib)
  --ssh-user <user>           User SSH di VPS Cloud (default: root)
  --ssh-port <port>           Port SSH VPS Cloud (default: 22)
  --ssh-key <path>            Path private key SSH (opsional)
  --for-docker                Tambahkan bind pada interface gateway Docker
                              agar container backend (host.docker.internal)
                              bisa mengakses tunnel MySQL secara privat
  --docker-gateway <ip>       IP gateway Docker manual (otomatis terdeteksi jika kosong)
  --local-mysql-port <port>   Port lokal tujuan sync MySQL (default: 13306)
  --remote-mysql-port <port>  Port MariaDB/MySQL di loopback VPS (default: 3306)
  --remote-backend-port <p>   Port reverse tunnel Backend di VPS (default: 13001)
  --local-backend-port <p>    Port Backend lokal (default: 3001)
  --remote-frontend-port <p>  Port reverse tunnel Frontend di VPS (default: 15173)
  --local-frontend-port <p>   Port Frontend lokal (default: 5173)
  --no-frontend               Jangan ekspos Frontend lokal ke VPS (hanya Backend + MySQL)
  --once                      Jalankan sekali tanpa loop reconnect otomatis
  -h, --help                  Tampilkan bantuan ini

Contoh:
  ./deploy/tunnel/connect-local-to-cloud.sh --vps-ip 203.0.113.10 --ssh-user ubuntu --for-docker
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --vps-ip) VPS_HOST="$2"; shift 2 ;;
    --ssh-user) VPS_USER="$2"; shift 2 ;;
    --ssh-port) VPS_SSH_PORT="$2"; shift 2 ;;
    --ssh-key) VPS_SSH_KEY="$2"; shift 2 ;;
    --for-docker) FOR_DOCKER="true"; shift ;;
    --docker-gateway) DOCKER_GATEWAY_IP="$2"; FOR_DOCKER="true"; shift 2 ;;
    --local-mysql-port) LOCAL_MYSQL_PORT="$2"; shift 2 ;;
    --remote-mysql-port) REMOTE_MYSQL_PORT="$2"; shift 2 ;;
    --remote-backend-port) REMOTE_BACKEND_PORT="$2"; shift 2 ;;
    --local-backend-port) LOCAL_BACKEND_PORT="$2"; shift 2 ;;
    --remote-frontend-port) REMOTE_FRONTEND_PORT="$2"; shift 2 ;;
    --local-frontend-port) LOCAL_FRONTEND_PORT="$2"; shift 2 ;;
    --no-frontend) INCLUDE_FRONTEND="false"; shift ;;
    --once) RUN_ONCE="true"; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Argumen tidak dikenal: $1" >&2; usage; exit 1 ;;
  esac
done

if [[ -z "$VPS_HOST" ]]; then
  echo "Error: --vps-ip wajib diisi." >&2
  usage
  exit 1
fi

if [[ "$FOR_DOCKER" == "true" && -z "$DOCKER_GATEWAY_IP" ]]; then
  if command -v docker >/dev/null 2>&1; then
    DOCKER_GATEWAY_IP="$(docker network inspect bridge --format '{{range .IPAM.Config}}{{.Gateway}}{{end}}' 2>/dev/null || true)"
  fi
  if [[ -z "$DOCKER_GATEWAY_IP" ]] && command -v ip >/dev/null 2>&1; then
    DOCKER_GATEWAY_IP="$(ip -4 addr show docker0 2>/dev/null | awk '/inet /{print $2}' | cut -d/ -f1 | head -n1 || true)"
  fi
  if [[ -z "$DOCKER_GATEWAY_IP" ]]; then
    DOCKER_GATEWAY_IP="172.17.0.1"
  fi
fi

SSH_ARGS=(
  -N
  -T
  -p "$VPS_SSH_PORT"
  -o ExitOnForwardFailure=yes
  -o ServerAliveInterval=15
  -o ServerAliveCountMax=3
  -o TCPKeepAlive=yes
  -o StrictHostKeyChecking=accept-new
  -L "127.0.0.1:${LOCAL_MYSQL_PORT}:127.0.0.1:${REMOTE_MYSQL_PORT}"
  -R "127.0.0.1:${REMOTE_BACKEND_PORT}:127.0.0.1:${LOCAL_BACKEND_PORT}"
)

if [[ -n "$VPS_SSH_KEY" ]]; then
  SSH_ARGS+=(-i "$VPS_SSH_KEY")
fi

if [[ "$FOR_DOCKER" == "true" && -n "$DOCKER_GATEWAY_IP" ]]; then
  SSH_ARGS+=(-L "${DOCKER_GATEWAY_IP}:${LOCAL_MYSQL_PORT}:127.0.0.1:${REMOTE_MYSQL_PORT}")
fi

if [[ "$INCLUDE_FRONTEND" == "true" ]]; then
  SSH_ARGS+=(-R "127.0.0.1:${REMOTE_FRONTEND_PORT}:127.0.0.1:${LOCAL_FRONTEND_PORT}")
fi

echo "Menghubungkan DENSO-LMS Lokal <-> Cloud (${VPS_USER}@${VPS_HOST}:${VPS_SSH_PORT})..."
echo "  [Forward MySQL ] 127.0.0.1:${LOCAL_MYSQL_PORT} -> ${VPS_HOST} (127.0.0.1:${REMOTE_MYSQL_PORT})"
if [[ "$FOR_DOCKER" == "true" ]]; then
  echo "  [Docker MySQL  ] ${DOCKER_GATEWAY_IP}:${LOCAL_MYSQL_PORT} -> ${VPS_HOST} (127.0.0.1:${REMOTE_MYSQL_PORT})"
fi
echo "  [Reverse API   ] ${VPS_HOST}:127.0.0.1:${REMOTE_BACKEND_PORT} -> 127.0.0.1:${LOCAL_BACKEND_PORT}"
if [[ "$INCLUDE_FRONTEND" == "true" ]]; then
  echo "  [Reverse Admin ] ${VPS_HOST}:127.0.0.1:${REMOTE_FRONTEND_PORT} -> 127.0.0.1:${LOCAL_FRONTEND_PORT}"
fi

if [[ "$RUN_ONCE" == "true" ]]; then
  exec ssh "${SSH_ARGS[@]}" "${VPS_USER}@${VPS_HOST}"
fi

if command -v autossh >/dev/null 2>&1; then
  export AUTOSSH_GATETIME=0
  exec autossh -M 0 "${SSH_ARGS[@]}" "${VPS_USER}@${VPS_HOST}"
fi

while true; do
  ssh "${SSH_ARGS[@]}" "${VPS_USER}@${VPS_HOST}" || true
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] Tunnel terputus, mencoba sambung ulang dalam 5 detik..." >&2
  sleep 5
done
