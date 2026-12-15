#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PORT="${1:-8080}"
LAN_IP="$(hostname -I 2>/dev/null | awk '{print $1}' || true)"

echo "=================================================="
echo "  Железная Лапа: Арена (Iron Paw Arena iOS PWA)"
echo "=================================================="
echo "Локально на ПК:    http://127.0.0.1:${PORT}"
if [[ -n "${LAN_IP}" ]]; then
  echo "На iPhone (Wi-Fi): http://${LAN_IP}:${PORT}"
  echo "  -> Откройте в Safari -> Поделиться -> На экран «Домой»"
fi
echo "=================================================="

exec python3 -m http.server "${PORT}" --bind 0.0.0.0 --directory "${DIR}/web"
