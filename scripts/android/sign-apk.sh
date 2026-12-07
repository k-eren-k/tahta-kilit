#!/bin/sh
set -eu

INPUT="$1"
OUTPUT="$2"
BUILD_TOOLS="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)"
KEYSTORE="${ANDROID_KEYSTORE_FILE:-}"
STORE_TYPE="${ANDROID_KEYSTORE_TYPE:-PKCS12}"

if [ -z "$KEYSTORE" ] || [ ! -f "$KEYSTORE" ]; then
  echo "::warning title=Kalici imza anahtari yok::APK test anahtariyla imzalandi. Telefonda guncelleme yerine silip yeniden kurmak gerekir. yayinla.bat dosyasini tekrar calistirin."
  KEYSTORE="$(mktemp -d)/test.keystore"
  keytool -genkeypair -keystore "$KEYSTORE" -storetype PKCS12 -storepass tahtakilit -keypass tahtakilit \
    -alias tahtakilit -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=TahtaKilit Test"
  STORE_PASS=tahtakilit
  KEY_ALIAS=tahtakilit
  KEY_PASS=tahtakilit
else
  STORE_PASS="$ANDROID_KEYSTORE_PASSWORD"
  KEY_ALIAS="${ANDROID_KEY_ALIAS:-tahtakilit}"
  KEY_PASS="${ANDROID_KEY_PASSWORD:-$STORE_PASS}"
fi

ALIGNED="$(mktemp -d)/aligned.apk"
"$BUILD_TOOLS/zipalign" -f -p 4 "$INPUT" "$ALIGNED"
"$BUILD_TOOLS/apksigner" sign --ks "$KEYSTORE" --ks-type "$STORE_TYPE" --ks-pass "pass:$STORE_PASS" \
  --ks-key-alias "$KEY_ALIAS" --key-pass "pass:$KEY_PASS" --out "$OUTPUT" "$ALIGNED"
"$BUILD_TOOLS/apksigner" verify "$OUTPUT"
