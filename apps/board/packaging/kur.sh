#!/bin/sh
set -eu
DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
DEB=$(find "$DIR" -maxdepth 1 -type f -name '*.deb' | head -n 1 || true)
if [ -z "$DEB" ]; then
  echo "Hata: Bu klasorde .deb kurulum dosyasi bulunamadi."
  printf "Kapatmak icin Enter'a basin..."
  read -r _ || true
  exit 1
fi
echo "Kuruluyor: $DEB"
if [ "$(id -u)" -ne 0 ]; then
  if command -v pkexec >/dev/null 2>&1 && [ -n "${DISPLAY:-}" ]; then
    pkexec sh -c 'apt-get update && apt-get install -y "$1"' _ "$DEB"
  else
    sudo apt-get update && sudo apt-get install -y "$DEB"
  fi
else
  apt-get update && apt-get install -y "$DEB"
fi
echo "Kurulum tamamlandi."
if [ -n "${DISPLAY:-}" ] && [ -x /usr/bin/tahta-kilit-board ]; then
  if [ "$(id -u)" -eq 0 ] && [ -n "${SUDO_USER:-}" ]; then
    sudo -E -u "$SUDO_USER" /usr/bin/tahta-kilit-board >/dev/null 2>&1 &
  elif [ "$(id -u)" -ne 0 ]; then
    /usr/bin/tahta-kilit-board >/dev/null 2>&1 &
  fi
fi
printf "Kapatmak icin Enter'a basin..."
read -r _ || true
