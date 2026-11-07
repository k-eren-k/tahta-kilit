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
        (0 until device.interfaceCount).any { device.getInterface(it).interfaceClass == UsbConstants.USB_CLASS_MASS_STORAGE }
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
                context.unregisterReceiver(this)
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
        if (devices.isEmpty()) return reply(id, JSONObject().put("drives", JSONArray()))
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
        val device = storage().firstOrNull { it.deviceName == deviceId } ?: return reply(id, JSONObject().put("error", "not_found"))
        Thread {
            val outcome = try {
                writeToUsb(device, token)
                JSONObject().put("ok", true)
            } catch (error: Exception) {
                JSONObject().put("error", error.message ?: "write_failed")
            }
            reply(id, outcome)
        }.start()
    }

    private fun writeToUsb(device: UsbDevice, token: String) {
        // USB cihazına doğrudan yazmak için Android Storage Access Framework kullan
        // veya harici depolama yolunu bul
        val usbPaths = listOf(
            "/storage/${device.deviceName}",
            "/mnt/media_rw/${device.deviceName}",
            "/storage/usbdisk",
            "/storage/usbotg"
        )
        
        val usbPath = usbPaths.firstOrNull { File(it).exists() && File(it).canWrite() }
            ?: throw IllegalStateException("usb_not_writable")
        
        val root = File(usbPath)
        val folder = File(root, ".tahtakilit").apply { mkdirs() }
        val file = File(folder, "anahtar.tkk")
        
        FileOutputStream(file).use { stream ->
            stream.write(token.toByteArray(Charsets.UTF_8))
            stream.flush()
        }
        
        // Doğrulama
        val written = file.readBytes()
        if (!written.contentEquals(token.toByteArray(Charsets.UTF_8))) {
            throw IllegalStateException("verify_failed")
        }
    }
}