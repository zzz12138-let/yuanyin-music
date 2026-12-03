#!/usr/bin/env bash
# 源起音乐 v0.11 · 数据库一键备份
# 用法：bash scripts/backup-db.sh
# 可选环境变量：BACKUP_DIR（默认 server/backups）、BACKUP_MIRROR_DIR（第二份存储目录）
set -euo pipefail

SERVER_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$SERVER_DIR"

# 生产环境优先读取 .env.production，其余回退 .env
ENV_FILE=".env"
if [ -f .env.production ] && { [ "${NODE_ENV:-}" = "production" ] || [ ! -f .env ]; }; then
  ENV_FILE=".env.production"
fi

read_env() {
  local key="$1" fallback="$2"
  if [ -f "$ENV_FILE" ]; then
    local value
    value="$(grep -E "^${key}=" "$ENV_FILE" | head -1 | cut -d= -f2-)"
    [ -n "$value" ] && printf '%s' "$value" || printf '%s' "$fallback"
  else
    printf '%s' "$fallback"
  fi
}

DB_HOST="$(read_env DB_HOST 127.0.0.1)"
DB_PORT="$(read_env DB_PORT 3306)"
DB_USER="$(read_env DB_USER root)"
DB_PASSWORD="$(read_env DB_PASSWORD '')"
DB_NAME="$(read_env DB_NAME yuanyin_music)"

BACKUP_DIR="${BACKUP_DIR:-$SERVER_DIR/backups}"
MIRROR_DIR="${BACKUP_MIRROR_DIR:-$(read_env BACKUP_MIRROR_DIR '')}"
MYSQLDUMP_BIN="${MYSQLDUMP_BIN:-$(read_env MYSQLDUMP_BIN mysqldump)}"
MYSQL_BIN="${MYSQL_BIN:-$(read_env MYSQL_BIN mysql)}"
VERIFY_BACKUP="${VERIFY_BACKUP:-1}"
VERIFY_DB_USER="${VERIFY_DB_USER:-$DB_USER}"
if [ "${VERIFY_DB_USER}" = "${DB_USER}" ]; then
  VERIFY_DB_PASSWORD="${VERIFY_DB_PASSWORD:-$DB_PASSWORD}"
else
  VERIFY_DB_PASSWORD="${VERIFY_DB_PASSWORD-}"
fi
VERIFY_DB_SOCKET="${VERIFY_DB_SOCKET:-}"

mkdir -p "$BACKUP_DIR"
ALERT_LOG="$BACKUP_DIR/backup-alert.log"
STATUS_FILE="$BACKUP_DIR/last-backup.json"
STATUS_OK=0
alert() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*" | tee -a "$ALERT_LOG" >&2; }
STAMP="$(date +%Y%m%d-%H%M%S)"
FILE="$BACKUP_DIR/${DB_NAME}-${STAMP}.sql.gz"
TMP_DB="${DB_NAME}_verify_$$"

if ! command -v "$MYSQLDUMP_BIN" >/dev/null 2>&1 && [ ! -x "$MYSQLDUMP_BIN" ]; then
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] backup failed: mysqldump not found ($MYSQLDUMP_BIN)" | tee -a "$BACKUP_DIR/backup-alert.log" >&2
  exit 1
fi

TMP_SQL="$(mktemp "${TMPDIR:-/tmp}/yuanyin-backup-XXXXXX.sql")"
trap 'if [ "$STATUS_OK" != "1" ]; then printf "{\"status\":\"failed\",\"time\":\"%s\",\"file\":null}\n" "$(date "+%Y-%m-%d %H:%M:%S")" > "$STATUS_FILE" 2>/dev/null || true; fi; rm -f "$TMP_SQL"' EXIT

if ! MYSQL_PWD="$DB_PASSWORD" "$MYSQLDUMP_BIN" \
  -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" \
  --single-transaction --no-tablespaces --routines --triggers --default-character-set=utf8mb4 \
  "$DB_NAME" > "$TMP_SQL"; then
  alert "backup failed: mysqldump exited with error"
  exit 1
fi

if [ ! -s "$TMP_SQL" ] || ! grep -q "CREATE TABLE" "$TMP_SQL"; then
  alert "backup failed: dump is empty or incomplete"
  exit 1
fi

gzip -c "$TMP_SQL" > "$FILE"

# v0.22：导入临时库验证可恢复性（需要 CREATE/DROP 权限；可用 VERIFY_BACKUP=0 关闭）
if [ "$VERIFY_BACKUP" = "1" ]; then
  if [ -n "$VERIFY_DB_SOCKET" ]; then
    MYSQL_ARGS=(--socket="$VERIFY_DB_SOCKET" -u "$VERIFY_DB_USER")
  else
    MYSQL_ARGS=(-h "$DB_HOST" -P "$DB_PORT" -u "$VERIFY_DB_USER")
  fi
  if MYSQL_PWD="$VERIFY_DB_PASSWORD" "$MYSQL_BIN" "${MYSQL_ARGS[@]}" -e "CREATE DATABASE \`$TMP_DB\`" 2>/dev/null; then
    trap 'MYSQL_PWD="$VERIFY_DB_PASSWORD" "$MYSQL_BIN" "${MYSQL_ARGS[@]}" -e "DROP DATABASE IF EXISTS \`$TMP_DB\`" >/dev/null 2>&1 || true; rm -f "$TMP_SQL"' EXIT
    if ! gzip -dc "$FILE" | MYSQL_PWD="$VERIFY_DB_PASSWORD" "$MYSQL_BIN" "${MYSQL_ARGS[@]}" "$TMP_DB"; then
      alert "backup verify failed: import into $TMP_DB failed ($FILE)"
      exit 1
    fi
    TABLE_COUNT="$(MYSQL_PWD="$VERIFY_DB_PASSWORD" "$MYSQL_BIN" "${MYSQL_ARGS[@]}" -N -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='$TMP_DB'")"
    MYSQL_PWD="$VERIFY_DB_PASSWORD" "$MYSQL_BIN" "${MYSQL_ARGS[@]}" -e "DROP DATABASE IF EXISTS \`$TMP_DB\`" >/dev/null 2>&1 || true
    if [ "${TABLE_COUNT:-0}" -lt 5 ]; then
      alert "backup verify failed: only ${TABLE_COUNT:-0} tables restored ($FILE)"
      exit 1
    fi
    echo "verify: $TABLE_COUNT tables restored"
  else
    alert "backup verify skipped: $VERIFY_DB_USER lacks CREATE DATABASE; set VERIFY_DB_USER/VERIFY_DB_SOCKET"
  fi
fi

# 只保留最近 7 天
find "$BACKUP_DIR" -name "${DB_NAME}-*.sql.gz" -type f -mtime +7 -delete

# 双份存储（如 iCloud / 云盘同步目录）
if [ -n "$MIRROR_DIR" ]; then
  mkdir -p "$MIRROR_DIR"
  cp "$FILE" "$MIRROR_DIR/"
  echo "mirror: $MIRROR_DIR/$(basename "$FILE")"
fi

STATUS_OK=1
printf '{"status":"success","time":"%s","file":"%s","tables":%s}\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$(basename "$FILE")" "${TABLE_COUNT:-0}" > "$STATUS_FILE"
echo "backup: $FILE"
