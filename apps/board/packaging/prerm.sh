#!/bin/sh
set -e
systemctl disable --now tahtakilit-ui.service tahtakilit-daemon.service || true
systemctl unmask ctrl-alt-del.target || true
exit 0
