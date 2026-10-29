#!/bin/sh
set -e
chmod 755 /usr/lib/tahtakilit/tahtakilit-daemon /usr/lib/tahtakilit/grant-display-access.sh
chmod 644 /etc/tahtakilit/daemon.env
systemctl mask ctrl-alt-del.target || true
sysctl -p /etc/sysctl.d/50-tahtakilit.conf || true
systemctl restart systemd-logind || true
systemctl daemon-reload || true
systemctl enable tahtakilit-daemon.service tahtakilit-ui.service || true
systemctl restart tahtakilit-daemon.service tahtakilit-ui.service || true
exit 0
