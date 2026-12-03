#!/usr/bin/env bash
# 源起音乐 v0.11 · 数据库一键恢复
# 用法：bash scripts/restore-db.sh backups/yuanyin_music-20261119-033000.sql.gz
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

FILE="${1:-}"
if [ -z "$FILE" ] || [ ! -f "$FILE" ]; then
  echo "用法：bash scripts/restore-db.sh <备份文件.sql.gz>"
  exit 1
fi

DB_HOST="$(read_env DB_HOST 127.0.0.1)"
DB_PORT="$(read_env DB_PORT 3306)"
DB_USER="$(read_env DB_USER root)"
DB_PASSWORD="$(read_env DB_PASSWORD '')"
DB_NAME="${DB_NAME_OVERRIDE:-$(read_env DB_NAME yuanyin_music)}"
MYSQL_BIN="${MYSQL_BIN:-mysql}"

echo "即将用 $FILE 覆盖数据库 $DB_NAME，当前数据会被替换。"
read -r -p "输入 yes 继续：" confirm
[ "$confirm" = "yes" ] || { echo "已取消"; exit 1; }

gunzip -c "$FILE" | MYSQL_PWD="$DB_PASSWORD" "$MYSQL_BIN" \
  -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" --default-character-set=utf8mb4 "$DB_NAME"

echo "恢复完成：$FILE"
