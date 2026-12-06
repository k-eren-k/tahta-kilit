#!/bin/sh
set -e
chmod 755 /usr/lib/tahtakilit/tahtakilit-daemon
chmod 644 /etc/tahtakilit/daemon.env /etc/xdg/autostart/tahtakilit.desktop
systemctl disable --now tahtakilit-ui.service 2>/dev/null || true
rm -f /lib/systemd/system/tahtakilit-ui.service /etc/systemd/system/tahtakilit-ui.service
rm -f /etc/lightdm/lightdm.conf.d/50-tahtakilit.conf /usr/lib/tahtakilit/grant-display-access.sh
rm -f /etc/systemd/logind.conf.d/50-tahtakilit.conf
rm -f /etc/X11/xorg.conf.d/10-tahtakilit.conf /etc/sysctl.d/50-tahtakilit.conf
systemctl unmask ctrl-alt-del.target 2>/dev/null || true
systemctl daemon-reload
systemctl enable tahtakilit-daemon.service
if ! systemctl restart tahtakilit-daemon.service || ! systemctl is-active --quiet tahtakilit-daemon.service; then
    printf '%s\n' 'TahtaKilit servisi başlatılamadı. journalctl -u tahtakilit-daemon.service ile inceleyin.' >&2
    exit 1
fi
exit 0
