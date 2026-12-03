#!/usr/bin/env bash
set -e
cd "$(dirname "$0")/.."
pm2 logs yuanyin-music
