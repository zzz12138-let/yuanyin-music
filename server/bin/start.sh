#!/usr/bin/env bash
set -e
cd "$(dirname "$0")/.."
pm2 start ecosystem.config.js
pm2 save
pm2 status
