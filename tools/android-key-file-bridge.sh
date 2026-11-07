#!/bin/sh
set -eu

APP="$1"
ANDROID="$APP/src-tauri/gen/android"
ACTIVITY="$(find "$ANDROID" -name MainActivity.kt | head -1)"
if [ -z "$ACTIVITY" ]; then
  echo "Android MainActivity.kt not found under $ANDROID" >&2
  exit 1
fi

DIR="$(dirname "$ACTIVITY")"
PACKAGE="$(sed -n 's/^package \(.*\)$/\1/p' "$ACTIVITY" | head -1)"
if [ -z "$PACKAGE" ]; then
  echo "Android package not found in $ACTIVITY" >&2
  exit 1
fi

sed "s/__PACKAGE__/$PACKAGE/" tools/android-key-file-bridge.kt > "$DIR/KeyFileBridge.kt"

USB_BRIDGE=""
if [ -f "$DIR/UsbBridge.kt" ]; then
  USB_BRIDGE='webView.addJavascriptInterface(UsbBridge(this, webView), "TahtaUsb")'
fi

cat > "$ACTIVITY" <<KOTLIN
package $PACKAGE

import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.view.View
import android.view.WindowInsetsController
import android.webkit.WebView
import app.tauri.TauriActivity

class MainActivity : TauriActivity() {
    private lateinit var keyFileBridge: KeyFileBridge

    override fun onWebViewCreate(webView: WebView) {
        super.onWebViewCreate(webView)
        window.statusBarColor = Color.rgb(245, 248, 255)
        window.navigationBarColor = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Color.rgb(245, 248, 255) else Color.BLACK
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.insetsController?.setSystemBarsAppearance(
                WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS,
                WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
            )
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            window.decorView.systemUiVisibility = window.decorView.systemUiVisibility or
                View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            window.decorView.systemUiVisibility = window.decorView.systemUiVisibility or View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
        }
        keyFileBridge = KeyFileBridge(this, webView)
        webView.addJavascriptInterface(keyFileBridge, "TahtaKeyFile")
        $USB_BRIDGE
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (::keyFileBridge.isInitialized && keyFileBridge.onActivityResult(requestCode, resultCode, data)) return
        super.onActivityResult(requestCode, resultCode, data)
    }
}
KOTLIN
