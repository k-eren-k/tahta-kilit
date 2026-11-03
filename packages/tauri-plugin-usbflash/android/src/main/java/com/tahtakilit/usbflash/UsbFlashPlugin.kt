package com.tahtakilit.usbflash

import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbManager
import android.net.Uri
import android.os.Build
import androidx.activity.result.ActivityResult
import androidx.documentfile.provider.DocumentFile
import app.tauri.annotation.ActivityCallback
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

@TauriPlugin
class UsbFlashPlugin(private val activity: Activity) : Plugin(activity) {

    private val permissionAction = "com.tahtakilit.usbflash.USB_PERMISSION"

    private fun usbManager(): UsbManager =
        activity.getSystemService(Context.USB_SERVICE) as UsbManager

    private fun deviceLabel(device: UsbDevice): String {
        val vendor = if (Build.VERSION.SDK_INT >= 33) device.manufacturerName else null
        val product = if (Build.VERSION.SDK_INT >= 33) device.productName else null
        val base = listOfNotNull(vendor, product).joinToString(" ").trim()
        return if (base.isNotEmpty()) base else "USB bellek"
    }

    private fun deviceToJson(device: UsbDevice): JSObject {
        val obj = JSObject()
        obj.put("name", deviceLabel(device))
        obj.put("serial", if (usbManager().hasPermission(device)) device.serialNumber.orEmpty() else "")
        obj.put("manufacturer", if (Build.VERSION.SDK_INT >= 33) device.manufacturerName.orEmpty() else "")
        obj.put("product", if (Build.VERSION.SDK_INT >= 33) device.productName.orEmpty() else "")
        return obj
    }

    private fun isMassStorage(device: UsbDevice): Boolean {
        for (i in 0 until device.interfaceCount) {
            if (device.getInterface(i).interfaceClass == UsbManagerConstants.USB_CLASS_MASS_STORAGE) return true
        }
        return false
    }

    @Command
    fun list_devices(invoke: Invoke) {
        val granted = JSObject()
        val pending = JSObject()
        val devices = usbManager().deviceList.values.filter(::isMassStorage)
        for (device in devices) {
            if (usbManager().hasPermission(device)) granted.put(device.deviceName, deviceToJson(device))
            else pending.put(device.deviceName, deviceToJson(device))
        }
        val result = JSObject()
        result.put("granted", granted)
        result.put("pending", pending)
        invoke.resolve(result)
    }

    @Command
    fun request_permission(invoke: Invoke) {
        val deviceName = invoke.getArgs().getString("deviceName", null)
            ?: return invoke.reject("deviceName gerekli")
        val device = usbManager().deviceList[deviceName] ?: return invoke.reject("bellek bulunamadi")
        if (usbManager().hasPermission(device)) {
            val result = JSObject()
            result.put("serial", device.serialNumber.orEmpty())
            return invoke.resolve(result)
        }
        val latch = CountDownLatch(1)
        var granted = false
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(context: Context, intent: Intent) {
                if (intent.action != permissionAction) return
                granted = intent.getBooleanExtra(UsbManager.EXTRA_PERMISSION_GRANTED, false)
                latch.countDown()
            }
        }
        val flags = if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
        val permissionIntent = PendingIntent.getBroadcast(activity, 0, Intent(permissionAction).setPackage(activity.packageName), flags)
        val filter = IntentFilter(permissionAction)
        if (Build.VERSION.SDK_INT >= 33) activity.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
        else activity.registerReceiver(receiver, filter)
        usbManager().requestPermission(device, permissionIntent)
        latch.await(15, TimeUnit.SECONDS)
        activity.unregisterReceiver(receiver)
        if (!granted) return invoke.reject("izin verilmedi")
        val result = JSObject()
        result.put("serial", device.serialNumber.orEmpty())
        invoke.resolve(result)
    }

    @Command
    fun pick_folder(invoke: Invoke) {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
        }
        startActivityForResult(invoke, intent, "folderPicked")
    }

    @ActivityCallback
    private fun folderPicked(invoke: Invoke, activityResult: ActivityResult) {
        val uri = activityResult.data?.data ?: return invoke.reject("klasor secilmedi")
        val takeFlags = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
        activity.contentResolver.takePersistableUriPermission(uri, takeFlags)
        val response = JSObject()
        response.put("uri", uri.toString())
        invoke.resolve(response)
    }

    @Command
    fun write_key(invoke: Invoke) {
        val args = invoke.getArgs()
        val uriString = args.getString("uri", null) ?: return invoke.reject("uri gerekli")
        val content = args.getString("content", null) ?: return invoke.reject("content gerekli")
        try {
            val root = DocumentFile.fromTreeUri(activity, Uri.parse(uriString))
                ?: return invoke.reject("bellek acilamadi")
            val dir = root.findFile(".tahtakilit")?.takeIf { it.isDirectory }
                ?: root.createDirectory(".tahtakilit")
                ?: return invoke.reject("klasor olusturulamadi")
            val target = dir.findFile("anahtar.tkk")?.takeIf { it.isFile }
                ?: dir.createFile("application/octet-stream", "anahtar.tkk")
                ?: return invoke.reject("dosya olusturulamadi")
            activity.contentResolver.openOutputStream(target.uri, "wt")?.use { stream ->
                stream.write(content.toByteArray(Charsets.UTF_8))
            } ?: return invoke.reject("yazma hatasi")
            val result = JSObject()
            result.put("ok", true)
            invoke.resolve(result)
        } catch (error: Exception) {
            invoke.reject(error.message ?: "yazma hatasi")
        }
    }
}

object UsbManagerConstants {
    const val USB_CLASS_MASS_STORAGE = 8
}