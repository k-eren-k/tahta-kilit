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

sed "s/__PACKAGE__/$PACKAGE/" scripts/android/android-key-file-bridge.kt > "$DIR/KeyFileBridge.kt"

USB_BRIDGE=""
if [ -f "$DIR/UsbBridge.kt" ]; then
  USB_BRIDGE='webView.addJavascriptInterface(UsbBridge(this, webView), "TahtaUsb")'
fi

cat > "$ACTIVITY" <<KOTLIN
package $PACKAGE

import android.Manifest
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.view.View
import android.view.WindowInsetsController
import android.webkit.ConsoleMessage
import android.webkit.GeolocationPermissions
import android.webkit.JsPromptResult
import android.webkit.JsResult
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebView
import androidx.core.content.ContextCompat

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
        val existingChromeClient = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) webView.webChromeClient else null
        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest?) {
                if (request == null) return
                val resources = request.resources ?: emptyArray()
                val wantsVideo = resources.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)
                if (wantsVideo && ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    runOnUiThread {
                        try {
                            request.grant(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE))
                        } catch (_: Throwable) {
                        }
                    }
                    return
                }
                if (existingChromeClient != null) {
                    existingChromeClient.onPermissionRequest(request)
                } else {
                    super.onPermissionRequest(request)
                }
            }

            override fun onPermissionRequestCanceled(request: PermissionRequest?) {
                if (existingChromeClient != null) existingChromeClient.onPermissionRequestCanceled(request)
                else super.onPermissionRequestCanceled(request)
            }

            override fun onShowFileChooser(view: WebView?, filePathCallback: ValueCallback<Array<Uri>>?, fileChooserParams: FileChooserParams?): Boolean {
                return existingChromeClient?.onShowFileChooser(view, filePathCallback, fileChooserParams)
                    ?: super.onShowFileChooser(view, filePathCallback, fileChooserParams)
            }

            override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
                return existingChromeClient?.onConsoleMessage(consoleMessage)
                    ?: super.onConsoleMessage(consoleMessage)
            }

            override fun onJsAlert(view: WebView?, url: String?, message: String?, result: JsResult?): Boolean {
                return existingChromeClient?.onJsAlert(view, url, message, result)
                    ?: super.onJsAlert(view, url, message, result)
            }

            override fun onJsConfirm(view: WebView?, url: String?, message: String?, result: JsResult?): Boolean {
                return existingChromeClient?.onJsConfirm(view, url, message, result)
                    ?: super.onJsConfirm(view, url, message, result)
            }

            override fun onJsPrompt(view: WebView?, url: String?, message: String?, defaultValue: String?, result: JsPromptResult?): Boolean {
                return existingChromeClient?.onJsPrompt(view, url, message, defaultValue, result)
                    ?: super.onJsPrompt(view, url, message, defaultValue, result)
            }

            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                if (existingChromeClient != null) existingChromeClient.onProgressChanged(view, newProgress)
                else super.onProgressChanged(view, newProgress)
            }

            override fun onReceivedTitle(view: WebView?, title: String?) {
                if (existingChromeClient != null) existingChromeClient.onReceivedTitle(view, title)
                else super.onReceivedTitle(view, title)
            }

            override fun onShowCustomView(view: View?, callback: CustomViewCallback?) {
                if (existingChromeClient != null) existingChromeClient.onShowCustomView(view, callback)
                else super.onShowCustomView(view, callback)
            }

            override fun onHideCustomView() {
                if (existingChromeClient != null) existingChromeClient.onHideCustomView()
                else super.onHideCustomView()
            }

            override fun onGeolocationPermissionsShowPrompt(origin: String?, callback: GeolocationPermissions.Callback?) {
                if (existingChromeClient != null) existingChromeClient.onGeolocationPermissionsShowPrompt(origin, callback)
                else super.onGeolocationPermissionsShowPrompt(origin, callback)
            }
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

if command -v cargo >/dev/null 2>&1; then
  cargo fetch --manifest-path "$APP/src-tauri/Cargo.toml" --target aarch64-linux-android >/dev/null 2>&1 || true
fi

CARGO_SRC="${CARGO_HOME:-$HOME/.cargo}/registry/src"
PATCHED_SCANNER=0
if [ -d "$CARGO_SRC" ]; then
  for PLUGIN_ANDROID in $(find "$CARGO_SRC" -type d -path '*/tauri-plugin-barcode-scanner-*/android' 2>/dev/null || true); do
    PATCHED_SCANNER=1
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
      const proguard = path.join(dir, "consumer-rules.pro");
      if (fs.existsSync(proguard)) {
        const rules = fs.readFileSync(proguard, "utf8");
        const extra = [
          "-keep class com.google.mlkit.** { *; }",
          "-keep class com.google.android.libraries.barhopper.** { *; }",
        ];
        const missing = extra.filter((line) => !rules.includes(line));
        if (missing.length) {
          fs.writeFileSync(proguard, rules.trimEnd() + "\n" + missing.join("\n") + "\n");
        }
      }
    ' "$PLUGIN_ANDROID"
    cat > "$PLUGIN_ANDROID/src/main/java/BarcodeScannerPlugin.kt" <<'BARCODE_KT'
package app.tauri.barcodescanner

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.drawable.Drawable
import android.net.Uri
import android.os.Build
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.provider.Settings
import android.view.ViewGroup
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.activity.result.ActivityResult
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import app.tauri.Logger
import app.tauri.PermissionState
import app.tauri.annotation.ActivityCallback
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.Permission
import app.tauri.annotation.PermissionCallback
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import com.google.common.util.concurrent.ListenableFuture
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage
import java.util.Collections
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

private const val PERMISSION_ALIAS_CAMERA = "camera"

@InvokeArg
class ScanOptions {
    var formats: Array<String>? = null
    var windowed: Boolean = false
    var cameraDirection: String? = null
}

@TauriPlugin(
    permissions = [
        Permission(strings = [Manifest.permission.CAMERA], alias = "camera")
    ]
)
class BarcodeScannerPlugin(private val activity: Activity) : Plugin(activity),
    ImageAnalysis.Analyzer {
    private lateinit var webView: WebView
    private var previewView: PreviewView? = null
    private var cameraProviderFuture: ListenableFuture<ProcessCameraProvider>? = null
    private var cameraProvider: ProcessCameraProvider? = null
    private var graphicOverlay: GraphicOverlay? = null
    private var camera: Camera? = null
        set(value) {
            field = value
            activeCamera = value
        }
    private var vibrator: Vibrator? = null
    private var scanner: com.google.mlkit.vision.barcode.BarcodeScanner? = null
    private var requestPermissionResponse: JSObject? = null
    private var windowed = false
    private val supportedFormats = supportedFormats()
    private val analyzing = AtomicBoolean(false)
    private val analysisExecutor = Executors.newSingleThreadExecutor()

    @Volatile
    private var savedInvoke: Invoke? = null
    private var webViewBackground: Drawable? = null

    override fun load(webView: WebView) {
        super.load(webView)
        this.webView = webView
    }

    private fun supportedFormats(): Map<String, Int> {
        val map: MutableMap<String, Int> = HashMap()
        map["UPC_A"] = Barcode.FORMAT_UPC_A
        map["UPC_E"] = Barcode.FORMAT_UPC_E
        map["EAN_8"] = Barcode.FORMAT_EAN_8
        map["EAN_13"] = Barcode.FORMAT_EAN_13
        map["CODE_39"] = Barcode.FORMAT_CODE_39
        map["CODE_93"] = Barcode.FORMAT_CODE_93
        map["CODE_128"] = Barcode.FORMAT_CODE_128
        map["CODABAR"] = Barcode.FORMAT_CODABAR
        map["ITF"] = Barcode.FORMAT_ITF
        map["AZTEC"] = Barcode.FORMAT_AZTEC
        map["DATA_MATRIX"] = Barcode.FORMAT_DATA_MATRIX
        map["PDF_417"] = Barcode.FORMAT_PDF417
        map["QR_CODE"] = Barcode.FORMAT_QR_CODE
        return Collections.unmodifiableMap(map)
    }

    private fun hasCamera(): Boolean {
        return try {
            activity.packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)
        } catch (_: Throwable) {
            false
        }
    }

    private fun runOnMain(block: () -> Unit) {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            block()
        } else {
            activity.runOnUiThread(block)
        }
    }

    private fun failActiveScan(reason: String) {
        runOnMain {
            val pending = savedInvoke
            destroy()
            pending?.reject(reason)
        }
    }

    private fun setupCamera(cameraDirection: String, windowed: Boolean) {
        runOnMain {
            try {
                if (savedInvoke == null) return@runOnMain
                val parent = webView.parent as? ViewGroup
                if (parent == null) {
                    failActiveScan("webview_parent_unavailable")
                    return@runOnMain
                }

                val nextPreview = PreviewView(activity)
                nextPreview.layoutParams = FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
                this.previewView = nextPreview

                val nextOverlay = GraphicOverlay(activity)
                nextOverlay.layoutParams = FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
                this.graphicOverlay = nextOverlay

                parent.addView(nextPreview)
                parent.addView(nextOverlay)

                this.windowed = windowed
                if (windowed) {
                    webView.bringToFront()
                    webViewBackground = webView.background
                    webView.setBackgroundColor(Color.TRANSPARENT)
                }

                val future = ProcessCameraProvider.getInstance(activity)
                this.cameraProviderFuture = future
                future.addListener(
                    {
                        try {
                            if (savedInvoke == null) return@addListener
                            val provider = future.get()
                            this.cameraProvider = provider
                            val facing = if (cameraDirection == "front") {
                                CameraSelector.LENS_FACING_FRONT
                            } else {
                                CameraSelector.LENS_FACING_BACK
                            }
                            bindPreview(provider, facing)
                        } catch (t: Throwable) {
                            Logger.error(t.message ?: t.toString())
                            failActiveScan("camera_provider_error")
                        }
                    },
                    ContextCompat.getMainExecutor(activity)
                )
            } catch (t: Throwable) {
                Logger.error(t.message ?: t.toString())
                failActiveScan("camera_setup_error")
            }
        }
    }

    private fun bindPreview(cameraProvider: ProcessCameraProvider, cameraDirection: Int) {
        runOnMain {
            try {
                val activePreview = previewView
                if (savedInvoke == null || activePreview == null) return@runOnMain
                cameraProvider.unbindAll()

                val preview = Preview.Builder().build()
                preview.setSurfaceProvider(activePreview.surfaceProvider)

                val imageAnalysis = ImageAnalysis.Builder()
                    .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                    .build()
                imageAnalysis.setAnalyzer(analysisExecutor, this)

                val selector = try {
                    val preferred = CameraSelector.Builder().requireLensFacing(cameraDirection).build()
                    if (cameraProvider.hasCamera(preferred)) {
                        preferred
                    } else if (cameraProvider.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA)) {
                        CameraSelector.DEFAULT_BACK_CAMERA
                    } else {
                        CameraSelector.DEFAULT_FRONT_CAMERA
                    }
                } catch (_: Throwable) {
                    CameraSelector.DEFAULT_BACK_CAMERA
                }

                camera = cameraProvider.bindToLifecycle(
                    activity as LifecycleOwner,
                    selector,
                    preview,
                    imageAnalysis
                )
            } catch (t: Throwable) {
                Logger.error(t.message ?: t.toString())
                failActiveScan("camera_bind_error")
            }
        }
    }

    private fun dismantleCamera() {
        runOnMain {
            try {
                cameraProvider?.unbindAll()
            } catch (_: Throwable) {
            }
            try {
                val parent = webView.parent as? ViewGroup
                if (previewView != null) parent?.removeView(previewView)
                if (graphicOverlay != null) parent?.removeView(graphicOverlay)
            } catch (_: Throwable) {
            }
            camera = null
            previewView = null
            graphicOverlay = null
            cameraProvider = null
        }
    }

    private fun getFormats(args: ScanOptions): List<Int> {
        val formats = ArrayList<Int>()
        for (format in args.formats ?: arrayOf()) {
            val targetedBarcodeFormat = supportedFormats[format]
            if (targetedBarcodeFormat != null) {
                formats.add(targetedBarcodeFormat)
            }
        }
        return formats
    }

    private fun destroy() {
        savedInvoke = null
        analyzing.set(false)
        val wasWindowed = windowed
        windowed = false
        try {
            scanner?.close()
        } catch (_: Throwable) {
        }
        scanner = null
        runOnMain {
            try {
                cameraProvider?.unbindAll()
            } catch (_: Throwable) {
            }
            try {
                val parent = webView.parent as? ViewGroup
                if (previewView != null) parent?.removeView(previewView)
                if (graphicOverlay != null) parent?.removeView(graphicOverlay)
            } catch (_: Throwable) {
            }
            camera = null
            previewView = null
            graphicOverlay = null
            cameraProvider = null
            if (wasWindowed) {
                try {
                    if (webViewBackground != null) {
                        webView.background = webViewBackground
                        webViewBackground = null
                    } else {
                        webView.setBackgroundColor(Color.WHITE)
                    }
                } catch (_: Throwable) {
                }
            }
        }
    }

    private fun configureCamera(formats: List<Int>): Boolean {
        return try {
            vibrator = try {
                ContextCompat.getSystemService(activity, Vibrator::class.java)
            } catch (_: Throwable) {
                null
            }
            val options = if (formats.isNotEmpty()) {
                val head = formats[0]
                val tail = formats.drop(1).toIntArray()
                BarcodeScannerOptions.Builder().setBarcodeFormats(head, *tail).build()
            } else {
                BarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_ALL_FORMATS).build()
            }
            scanner = BarcodeScanning.getClient(options)
            true
        } catch (t: Throwable) {
            Logger.error(t.message ?: t.toString())
            false
        }
    }

    override fun analyze(image: ImageProxy) {
        val activeScanner = scanner
        val activeInvoke = savedInvoke
        @SuppressLint("UnsafeOptInUsageError")
        val mediaImage = try {
            image.image
        } catch (_: Throwable) {
            null
        }
        if (mediaImage == null || activeScanner == null || activeInvoke == null || !analyzing.compareAndSet(false, true)) {
            try {
                image.close()
            } catch (_: Throwable) {
            }
            return
        }
        try {
            val inputImage = InputImage.fromMediaImage(mediaImage, image.imageInfo.rotationDegrees)
            activeScanner
                .process(inputImage)
                .addOnSuccessListener { barcodes ->
                    if (barcodes.isNotEmpty()) {
                        val barcode = barcodes[0]
                        val rawValue = barcode.rawValue ?: ""
                        if (rawValue.isNotEmpty()) {
                            val bounds = barcode.boundingBox
                            val rawFormat = barcode.format
                            var format: String? = null
                            for (entry in supportedFormats.entries) {
                                if (entry.value == rawFormat) {
                                    format = entry.key
                                    break
                                }
                            }
                            val jsObject = JSObject()
                            jsObject.put("content", rawValue)
                            jsObject.put("format", format)
                            jsObject.put("bounds", bounds?.flattenToString())
                            runOnMain {
                                val pending = savedInvoke
                                destroy()
                                pending?.resolve(jsObject)
                            }
                        }
                    }
                }
                .addOnFailureListener { e ->
                    Logger.error(e.message ?: e.toString())
                }
                .addOnCompleteListener {
                    analyzing.set(false)
                    try {
                        image.close()
                    } catch (_: Throwable) {
                    }
                }
        } catch (t: Throwable) {
            analyzing.set(false)
            try {
                image.close()
            } catch (_: Throwable) {
            }
            Logger.error(t.message ?: t.toString())
            failActiveScan("scanner_error")
        }
    }

    @Suppress("DEPRECATION")
    @Command
    fun vibrate(invoke: Invoke) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator?.vibrate(
                    VibrationEffect.createOneShot(
                        50,
                        VibrationEffect.DEFAULT_AMPLITUDE
                    )
                )
            }
        } catch (_: Throwable) {
        }
        invoke.resolve()
    }

    @Command
    fun cancel(invoke: Invoke) {
        try {
            val pending = savedInvoke
            destroy()
            pending?.reject("cancelled")
        } catch (_: Throwable) {
        }
        invoke.resolve()
    }

    @Command
    fun scan(invoke: Invoke) {
        try {
            val args = invoke.parseArgs(ScanOptions::class.java)
            if (!hasCamera()) {
                invoke.reject("no_camera")
                return
            }
            if (getPermissionState(PERMISSION_ALIAS_CAMERA) != PermissionState.GRANTED) {
                invoke.reject("permission_denied")
                return
            }
            destroy()
            if (!configureCamera(getFormats(args))) {
                destroy()
                invoke.reject("scanner_init_failed")
                return
            }
            savedInvoke = invoke
            webViewBackground = null
            setupCamera(args.cameraDirection ?: "back", args.windowed)
        } catch (t: Throwable) {
            Logger.error(t.message ?: t.toString())
            destroy()
            invoke.reject("scan_failed")
        }
    }

    @SuppressLint("ObsoleteSdkInt")
    @PermissionCallback
    fun cameraPermissionCallback(invoke: Invoke) {
        val pendingResponse = requestPermissionResponse ?: return
        val granted = getPermissionState(PERMISSION_ALIAS_CAMERA) === PermissionState.GRANTED
        if (granted) {
            pendingResponse.put(PERMISSION_ALIAS_CAMERA, PermissionState.GRANTED)
        } else {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                pendingResponse.put(PERMISSION_ALIAS_CAMERA, PermissionState.DENIED)
            } else {
                pendingResponse.put(PERMISSION_ALIAS_CAMERA, PermissionState.GRANTED)
            }
        }
        invoke.resolve(pendingResponse)
        this.requestPermissionResponse = null
    }

    @SuppressLint("ObsoleteSdkInt")
    @Command
    override fun requestPermissions(invoke: Invoke) {
        val response = JSObject()
        this.requestPermissionResponse = response
        if (getPermissionState(PERMISSION_ALIAS_CAMERA) === PermissionState.GRANTED) {
            response.put(PERMISSION_ALIAS_CAMERA, PermissionState.GRANTED)
        } else {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                requestPermissionForAlias(
                    PERMISSION_ALIAS_CAMERA,
                    invoke,
                    "cameraPermissionCallback"
                )
                return
            } else {
                response.put(PERMISSION_ALIAS_CAMERA, PermissionState.GRANTED)
            }
        }
        invoke.resolve(response)
    }

    @Command
    fun openAppSettings(invoke: Invoke) {
        val intent = Intent(
            Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
            Uri.fromParts("package", activity.packageName, null)
        )
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        startActivityForResult(invoke, intent, "openSettingsResult")
    }

    @ActivityCallback
    private fun openSettingsResult(invoke: Invoke, result: ActivityResult) {
        invoke.resolve()
    }

    companion object {
        @Volatile
        private var activeCamera: Camera? = null

        @JvmStatic
        fun getActiveCamera(): Camera? = activeCamera
    }
}
BARCODE_KT
  done
fi

if grep -q "tauri-plugin-barcode-scanner" "$APP/src-tauri/Cargo.toml" && [ "$PATCHED_SCANNER" -eq 0 ]; then
  echo "tauri-plugin-barcode-scanner sources not found in $CARGO_SRC" >&2
  exit 1
fi
