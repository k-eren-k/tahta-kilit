#!/bin/sh
set -e
id tahtakilit >/dev/null 2>&1 || useradd --system --create-home --shell /usr/sbin/nologin tahtakilit
exit 0
