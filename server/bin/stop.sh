#!/usr/bin/env bash
set -e
cd "$(dirname "$0")/.."
pm2 stop yuanyin-music
pm2 status
