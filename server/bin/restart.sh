#!/usr/bin/env bash
set -e
cd "$(dirname "$0")/.."
pm2 restart yuanyin-music --update-env
pm2 status
