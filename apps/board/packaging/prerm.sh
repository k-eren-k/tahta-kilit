#!/bin/sh
set -e
systemctl disable --now tahtakilit-ui.service tahtakilit-daemon.service || true
exit 0
