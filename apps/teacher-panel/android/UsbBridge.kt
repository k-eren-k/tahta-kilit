package __PACKAGE__

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.usb.UsbConstants
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbManager
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream

class UsbBridge(private val context: Context, private val webView: WebView) {
    private val manager = context.getSystemService(Context.USB_SERVICE) as UsbManager
    private val main = Handler(Looper.getMainLooper())
    private val action = "com.tahtakilit.USB_PERMISSION"

    private fun storage(): List<UsbDevice> = manager.deviceList.values.filter { device ->
        device.deviceClass == UsbConstants.USB_CLASS_MASS_STORAGE ||
            (0 until device.interfaceCount).any { device.getInterface(it).interfaceClass == UsbConstants.USB_CLASS_MASS_STORAGE }
    }

    private fun mountedRoots(): List<File> {
        val candidates = linkedSetOf<File>()
        context.getExternalFilesDirs(null).filterNotNull().forEach { appDir ->
            if (!Environment.isExternalStorageEmulated(appDir)) {
                val root = appDir.parentFile?.parentFile?.parentFile?.parentFile
                if (root != null && root.exists()) candidates.add(root)
                candidates.add(appDir)
            }
        }
        listOf("/storage", "/mnt/media_rw").forEach { base ->
            File(base).listFiles()?.forEach { child ->
                val name = child.name.lowercase()
                if (child.isDirectory && name != "emulated" && name != "self" && name != "enc_emulated") {
                    candidates.add(child)
                }
            }
        }
        listOf("/storage/usbdisk", "/storage/usbotg", "/mnt/usb_storage").forEach { path ->
            val file = File(path)
            if (file.exists() && file.isDirectory) candidates.add(file)
        }
        return candidates.filter { it.exists() && it.canWrite() }
    }

    private fun reply(id: String, body: JSONObject) {
        main.post { webView.evaluateJavascript("window.__tahtaUsb && window.__tahtaUsb(${JSONObject.quote(id)}, ${body})", null) }
    }

    private fun describe(device: UsbDevice): JSONObject {
        val serial = try { device.serialNumber } catch (error: SecurityException) { null }
        return JSONObject().put("id", device.deviceName).put("name", device.productName ?: device.deviceName).put("serial", serial ?: "")
    }

    private fun withPermission(device: UsbDevice, done: (Boolean) -> Unit) {
        if (manager.hasPermission(device)) return done(true)
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(received: Context, intent: Intent) {
                try {
                    context.unregisterReceiver(this)
                } catch (_: Exception) {}
                done(intent.getBooleanExtra(UsbManager.EXTRA_PERMISSION_GRANTED, false))
            }
        }
        val filter = IntentFilter(action)
        if (Build.VERSION.SDK_INT >= 33) context.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED) else context.registerReceiver(receiver, filter)
        val flags = PendingIntent.FLAG_MUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        manager.requestPermission(device, PendingIntent.getBroadcast(context, 0, Intent(action).setPackage(context.packageName), flags))
    }

    @JavascriptInterface
    fun list(id: String) {
        val devices = storage()
        if (devices.isEmpty()) {
            val roots = mountedRoots()
            val array = JSONArray()
            roots.forEach { root ->
                array.put(JSONObject().put("id", "path:${root.absolutePath}").put("name", root.name).put("serial", root.name))
            }
            return reply(id, JSONObject().put("drives", array))
        }
        val result = JSONArray()
        var pending = devices.size
        devices.forEach { device ->
            withPermission(device) { granted ->
                if (granted) result.put(describe(device))
                pending -= 1
                if (pending == 0) reply(id, JSONObject().put("drives", result))
            }
        }
    }

    @JavascriptInterface
    fun write(id: String, deviceId: String, token: String) {
        Thread {
            val outcome = try {
                writeToUsb(deviceId, token)
                JSONObject().put("ok", true)
            } catch (error: Exception) {
                JSONObject().put("error", error.message ?: "write_failed")
            }
            reply(id, outcome)
        }.start()
    }

    private fun writeToUsb(deviceId: String, token: String) {
        val explicit = if (deviceId.startsWith("path:")) File(deviceId.removePrefix("path:")) else null
        val root = (listOfNotNull(explicit) + mountedRoots()).firstOrNull { it.exists() && it.canWrite() }
            ?: throw IllegalStateException("usb_not_writable")

        val bytes = token.toByteArray(Charsets.UTF_8)
        val folder = File(root, ".tahtakilit").apply { mkdirs() }
        val file = File(folder, "anahtar.tkk")

        FileOutputStream(file).use { stream ->
            stream.write(bytes)
            stream.flush()
            try {
                stream.fd.sync()
            } catch (_: Exception) {}
        }

        val written = file.readBytes()
        if (!written.contentEquals(bytes)) {
            throw IllegalStateException("verify_failed")
        }
    }
}
