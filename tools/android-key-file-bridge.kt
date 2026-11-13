package __PACKAGE__

import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.result.ActivityResult
import org.json.JSONObject

class KeyFileBridge(private val activity: MainActivity, private val webView: WebView) {
    private val main = Handler(Looper.getMainLooper())
    private var pendingId: String? = null
    private var pendingToken: String? = null

    @JavascriptInterface
    fun save(id: String, fileName: String, token: String) {
        main.post {
            if (pendingId != null) {
                reply(id, JSONObject().put("error", "save_busy"))
                return@post
            }

            pendingId = id
            pendingToken = token
            val safeName = fileName.substringAfterLast('/').substringAfterLast('\\')
            val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = "application/octet-stream"
                putExtra(Intent.EXTRA_TITLE, safeName)
            }
            try {
                activity.getPluginManager().startActivityForResult(intent) { result ->
                    finishSave(id, token, result)
                }
            } catch (error: Exception) {
                pendingId = null
                pendingToken = null
                reply(id, JSONObject().put("error", "save_unavailable"))
            }
        }
    }

    private fun finishSave(id: String, token: String, result: ActivityResult?) {
        pendingId = null
        pendingToken = null

        val uri = result?.data?.data
        if (result?.resultCode != android.app.Activity.RESULT_OK || uri == null) {
            reply(id, JSONObject().put("cancelled", true))
            return
        }

        try {
            val output = activity.contentResolver.openOutputStream(uri)
                ?: throw IllegalStateException("Could not open the selected file")
            output.use { it.write(token.toByteArray(Charsets.UTF_8)) }
            reply(id, JSONObject().put("ok", true))
        } catch (error: Exception) {
            reply(id, JSONObject().put("error", error.message ?: "file_save_failed"))
        }
    }

    private fun reply(id: String, body: JSONObject) {
        main.post {
            webView.evaluateJavascript("window.__tahtaKeyFile && window.__tahtaKeyFile(${JSONObject.quote(id)}, $body)", null)
        }
    }
}
