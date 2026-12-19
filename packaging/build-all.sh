#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
mkdir -p "${ROOT}/install"

echo "[1/3] Building Debian (.deb) and RPM (.rpm) packages..."
python3 "${ROOT}/packaging/build_linux_packages.py"

echo "[2/3] Building Arch Linux (.pkg.tar.zst) package..."
if command -v makepkg >/dev/null 2>&1; then
  (
    cd "${ROOT}/packaging/arch"
    PKGDEST="${ROOT}/install" BUILDDIR="/tmp/makepkg-ironpaw" makepkg -f --nodeps
    rm -rf pkg src
  )
fi

echo "[3/3] Building Windows (.exe) and iPhone installers..."
python3 "${ROOT}/packaging/build_win_and_iphone.py"

echo "Done! Installers in ${ROOT}/install:"
ls -lh "${ROOT}/install"
