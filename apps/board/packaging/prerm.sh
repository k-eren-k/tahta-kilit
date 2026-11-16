#!/bin/sh
set -e
systemctl disable --now tahtakilit-daemon.service 2>/dev/null || true
pkill -f tahta-kilit-board || true
exit 0
