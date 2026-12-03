#!/usr/bin/env bash
# v0.12 简易健康检查：失败时写入 logs/monitor-YYYY-MM-DD.log 并以非 0 退出，便于 cron / 监控平台告警。
set -u

BASE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3000/api/health}"
LOG_DIR="${MONITOR_LOG_DIR:-$BASE_DIR/logs}"
LOG_FILE="$LOG_DIR/monitor-$(date +%Y-%m-%d).log"

mkdir -p "$LOG_DIR"

if curl -fsS --max-time 5 "$HEALTH_URL" >/dev/null 2>&1; then
  if [ "${MONITOR_VERBOSE:-0}" = "1" ]; then
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] ok $HEALTH_URL" >>"$LOG_FILE"
  fi
  exit 0
fi

echo "[$(date '+%Y-%m-%d %H:%M:%S')] health check failed: $HEALTH_URL" >>"$LOG_FILE"
exit 1
