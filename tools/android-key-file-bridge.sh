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

import android.graphics.Color
import android.os.Build
import android.view.View
import android.view.WindowInsetsController
import android.webkit.WebView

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

}
KOTLIN

MANIFEST="$(find "$ANDROID" -name AndroidManifest.xml -path '*src/main*' | head -1)"
if [ -n "$MANIFEST" ] && ! grep -q "com.google.mlkit.vision.DEPENDENCIES" "$MANIFEST"; then
  node -e '
    const fs = require("node:fs");
    const file = process.argv[1];
    const xml = fs.readFileSync(file, "utf8");
    const meta = "    <meta-data android:name=\"com.google.mlkit.vision.DEPENDENCIES\" android:value=\"barcode\" />\n";
    if (!xml.includes("com.google.mlkit.vision.DEPENDENCIES") && xml.includes("</application>")) {
      fs.writeFileSync(file, xml.replace("</application>", meta + "    </application>"));
    }
  ' "$MANIFEST"
fi

CARGO_SRC="${CARGO_HOME:-$HOME/.cargo}/registry/src"
if [ -d "$CARGO_SRC" ]; then
  for PLUGIN_ANDROID in $(find "$CARGO_SRC" -type d -path '*/tauri-plugin-barcode-scanner-*/android' 2>/dev/null || true); do
    node -e '
      const fs = require("node:fs");
      const path = require("node:path");
      const dir = process.argv[1];
      const gradle = path.join(dir, "build.gradle.kts");
      if (fs.existsSync(gradle)) {
        const text = fs.readFileSync(gradle, "utf8");
        const next = text.replace(/implementation\("com\.google\.android\.gms:play-services-mlkit-barcode-scanning:[^"]+"\)/, "implementation(\"com.google.mlkit:barcode-scanning:17.3.0\")");
        if (next !== text) fs.writeFileSync(gradle, next);
      }
      const plugin = path.join(dir, "src", "main", "java", "BarcodeScannerPlugin.kt");
      if (fs.existsSync(plugin)) {
        const eol = "\n";
        let kt = fs.readFileSync(plugin, "utf8").replace(/\r\n/g, eol);
        kt = kt.replace(
          /private fun destroy\(\) \{\n\s*dismantleCamera\(\)\n\s*savedInvoke = null\n\s*if \(windowed\) \{\n\s*if \(webViewBackground != null\) \{\n\s*webView\.background = webViewBackground\n\s*webViewBackground = null\n\s*\} else \{\n\s*webView\.setBackgroundColor\(Color\.WHITE\)\n\s*\}\n\s*\}\n\s*\}/,
          "private fun destroy() {\n        dismantleCamera()\n        savedInvoke = null\n        if (windowed) {\n            windowed = false\n            activity.runOnUiThread {\n                if (webViewBackground != null) {\n                    webView.background = webViewBackground\n                    webViewBackground = null\n                } else {\n                    webView.setBackgroundColor(Color.WHITE)\n                }\n            }\n        }\n    }"
        );
        kt = kt.replace(
          /private fun mapFormats\(integers: List<Int>\): IntArray \{\n\s*val ret = IntArray\(integers\.size\)\n\s*for \(i in ret\.indices\) \{\n\s*if \(integers\[i\] != Barcode\.FORMAT_QR_CODE\) ret\[i\] = integers\[i\]\n\s*\}\n\s*return ret\n\s*\}/,
          "private fun mapFormats(integers: List<Int>): IntArray {\n        return integers.filter { it != Barcode.FORMAT_QR_CODE }.toIntArray()\n    }"
        );
        if (!kt.includes("val activeScanner = scanner")) {
          kt = kt.replace(
            /if \(mediaImage != null\) \{\n\s*val inputImage =\n\s*InputImage\.fromMediaImage\(mediaImage, image\.imageInfo\.rotationDegrees\)\n\s*scanner\n\s*\?\.process\(inputImage\)\n\s*\?\.addOnSuccessListener/,
            "val activeScanner = scanner\n        if (mediaImage == null || activeScanner == null) {\n            image.close()\n            return\n        }\n        val inputImage =\n            InputImage.fromMediaImage(mediaImage, image.imageInfo.rotationDegrees)\n        activeScanner\n            .process(inputImage)\n            .addOnSuccessListener"
          );
          kt = kt.replace(
            /\n\s*\?\.addOnFailureListener/,
            "\n            .addOnFailureListener"
          );
          kt = kt.replace(
            /\n\s*\?\.addOnCompleteListener \{\n\s*image\.close\(\)\n\s*mediaImage\.close\(\)\n\s*\}\n\s*\}/,
            "\n            .addOnCompleteListener {\n                image.close()\n            }"
          );
        }
        fs.writeFileSync(plugin, kt);
      }
    ' "$PLUGIN_ANDROID"
  done
fi
