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

MANIFEST="$(find "$ANDROID" -name AndroidManifest.xml -path '*src/main*' | head -1)"
if ! grep -q usb.host "$MANIFEST"; then
  sed -i 's|<application|<uses-feature android:name="android.hardware.usb.host" android:required="false" />\n    <application|' "$MANIFEST"
fi