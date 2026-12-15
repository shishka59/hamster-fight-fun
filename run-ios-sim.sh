#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SIM_FILE="file://${DIR}/web/ios-simulator.html"

echo "Запуск iOS-симулятора: ${SIM_FILE}"
if command -v firefox >/dev/null 2>&1; then
  nohup firefox --new-window "${SIM_FILE}" >/dev/null 2>&1 &
elif command -v xdg-open >/dev/null 2>&1; then
  nohup xdg-open "${SIM_FILE}" >/dev/null 2>&1 &
else
  echo "Откройте в браузере: ${SIM_FILE}"
  exit 1
fi
