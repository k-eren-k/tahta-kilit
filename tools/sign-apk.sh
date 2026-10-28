#!/bin/sh
set -eu

INPUT="$1"
OUTPUT="$2"
BUILD_TOOLS="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)"
KEYSTORE="${ANDROID_KEYSTORE_FILE:-}"

if [ -z "$KEYSTORE" ] || [ ! -f "$KEYSTORE" ]; then
  KEYSTORE="$(mktemp -d)/test.keystore"
  keytool -genkeypair -keystore "$KEYSTORE" -storepass tahtakilit -keypass tahtakilit \
    -alias tahtakilit -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=TahtaKilit Test"
  STORE_PASS=tahtakilit
  KEY_ALIAS=tahtakilit
  KEY_PASS=tahtakilit
else
  STORE_PASS="$ANDROID_KEYSTORE_PASSWORD"
  KEY_ALIAS="$ANDROID_KEY_ALIAS"
  KEY_PASS="$ANDROID_KEY_PASSWORD"
fi

ALIGNED="$(mktemp -d)/aligned.apk"
"$BUILD_TOOLS/zipalign" -f -p 4 "$INPUT" "$ALIGNED"
"$BUILD_TOOLS/apksigner" sign --ks "$KEYSTORE" --ks-pass "pass:$STORE_PASS" \
  --ks-key-alias "$KEY_ALIAS" --key-pass "pass:$KEY_PASS" --out "$OUTPUT" "$ALIGNED"
"$BUILD_TOOLS/apksigner" verify "$OUTPUT"
