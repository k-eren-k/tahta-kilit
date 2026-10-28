#!/bin/sh
set -eu

MANIFEST="$(find "$1/gen/android" -name AndroidManifest.xml -path '*src/main*' | head -1)"
if ! grep -q usesCleartextTraffic "$MANIFEST"; then
  sed -i 's#<application#<application android:usesCleartextTraffic="true"#' "$MANIFEST"
fi
