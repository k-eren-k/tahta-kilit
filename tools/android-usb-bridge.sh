#!/bin/sh
set -eu

APP="$1"
ANDROID="$APP/src-tauri/gen/android"
ACTIVITY="$(find "$ANDROID" -name MainActivity.kt | head -1)"
DIR="$(dirname "$ACTIVITY")"
PACKAGE="$(sed -n 's/^package \(.*\)$/\1/p' "$ACTIVITY" | head -1)"

sed "s/__PACKAGE__/$PACKAGE/" "$APP/android/UsbBridge.kt" > "$DIR/UsbBridge.kt"

cat > "$ACTIVITY" <<KOTLIN
package $PACKAGE

import android.webkit.WebView

class MainActivity : TauriActivity() {
    override fun onWebViewCreate(webView: WebView) {
        super.onWebViewCreate(webView)
        webView.addJavascriptInterface(UsbBridge(this, webView), "TahtaUsb")
    }
}
KOTLIN

GRADLE="$(find "$ANDROID/app" -maxdepth 1 -name 'build.gradle.kts' | head -1)"
if ! grep -q libaums "$GRADLE"; then
  sed -i '0,/^dependencies {/s//dependencies {\n    implementation("com.github.mjdev:libaums:0.10.0")/' "$GRADLE"
fi

# Repository ekleme - daha sağlam yaklaşım
SETTINGS="$ANDROID/build.gradle.kts"
if ! grep -q jitpack "$SETTINGS"; then
  # mavenCentral() varsa onun altına ekle, yoksa repositories bloğunun sonuna ekle
  if grep -q 'mavenCentral()' "$SETTINGS"; then
    sed -i '/mavenCentral()/a\        maven { url = uri("https://jitpack.io") }' "$SETTINGS"
  else
    # repositories bloğunu bul ve içine ekle
    sed -i '/repositories\s*{/,/}/s|}\s*$|    maven { url = uri("https://jitpack.io") }\n}|' "$SETTINGS"
  fi
fi

MANIFEST="$(find "$ANDROID" -name AndroidManifest.xml -path '*src/main*' | head -1)"
if ! grep -q usb.host "$MANIFEST"; then
  sed -i 's#<application#<uses-feature android:name="android.hardware.usb.host" android:required="false" />\n    <application#' "$MANIFEST"
fi