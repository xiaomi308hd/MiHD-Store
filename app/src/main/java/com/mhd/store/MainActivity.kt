package com.mhd.store

import android.app.Activity
import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

class MainActivity : Activity() {
    private lateinit var web: WebView

    @Volatile
    private var lastDownloadId: Long = -1L

    private var pageReady = false

    private val cacheFile by lazy { File(filesDir, "apps.json") }
    private val prefs by lazy { getSharedPreferences("store", Context.MODE_PRIVATE) }

    private val downloadReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != DownloadManager.ACTION_DOWNLOAD_COMPLETE) return
            val id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L)
            if (id != lastDownloadId) return

            val manager = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
            val cursor = manager.query(DownloadManager.Query().setFilterById(id))
            val successful = cursor?.use {
                it.moveToFirst() &&
                    it.getInt(it.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)) ==
                    DownloadManager.STATUS_SUCCESSFUL
            } ?: false

            runOnUiThread {
                web.evaluateJavascript(
                    "window.onNativeDownloadComplete && window.onNativeDownloadComplete($id, $successful)",
                    null
                )
                if (!successful) {
                    Toast.makeText(
                        this@MainActivity,
                        "Tải APK thất bại. Hãy kiểm tra kết nối mạng hoặc liên kết tải.",
                        Toast.LENGTH_LONG
                    ).show()
                }
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this)
        web.setBackgroundColor(android.graphics.Color.rgb(8, 10, 22))
        web.settings.javaScriptEnabled = true
        web.settings.allowFileAccess = true
        web.webChromeClient = WebChromeClient()
        val thumbs = ThumbCache(File(cacheDir, "thumbs"))
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView?,
                request: WebResourceRequest?
            ): WebResourceResponse? = request?.url?.let { thumbs.intercept(it) }

            override fun onPageFinished(view: WebView?, url: String?) {
                pageReady = true
                web.requestFocus()
                refreshCatalog()
            }
        }
        web.addJavascriptInterface(StoreBridge(), "MiHD")
        setContentView(web)
        web.loadUrl("file:///android_asset/index.html")

        val filter = IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE)
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(downloadReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("DEPRECATION")
            registerReceiver(downloadReceiver, filter)
        }
    }

    override fun onResume() {
        super.onResume()
        web.requestFocus()
        if (pageReady) {
            web.evaluateJavascript("window.mihdResume && window.mihdResume()", null)
            refreshCatalog()
        }
    }

    // Tải danh sách ứng dụng mới nhất từ mạng; lỗi thì giữ bản đang có
    private fun refreshCatalog() {
        val address = BuildConfig.CATALOG_URL
        if (address.isEmpty()) return
        Thread {
            try {
                val connection = URL("$address?t=${System.currentTimeMillis()}")
                    .openConnection() as HttpURLConnection
                connection.connectTimeout = 10000
                connection.readTimeout = 10000
                connection.useCaches = false
                try {
                    if (connection.responseCode == 200) {
                        val text = connection.inputStream.bufferedReader(Charsets.UTF_8)
                            .use { it.readText() }
                        runOnUiThread {
                            if (!isDestroyed) web.evaluateJavascript(
                                "window.onRemoteCatalog && window.onRemoteCatalog(${JSONObject.quote(text)})",
                                null
                            )
                        }
                    }
                } finally {
                    connection.disconnect()
                }
            } catch (_: Exception) {
            }
        }.start()
    }

    private fun openDownloadedApk(id: Long) {
        if (id < 0L) return

        val manager = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
        // Android 6 trở xuống: trình cài đặt chỉ nhận đường dẫn file://
        val apkUri = if (Build.VERSION.SDK_INT >= 24) {
            manager.getUriForDownloadedFile(id)
        } else {
            manager.query(DownloadManager.Query().setFilterById(id))?.use {
                if (it.moveToFirst()) {
                    it.getString(it.getColumnIndexOrThrow(DownloadManager.COLUMN_LOCAL_URI))
                        ?.let { local -> Uri.parse(local) }
                } else null
            }
        }
        if (apkUri == null) {
            Toast.makeText(this, "Không tìm thấy tệp APK đã tải.", Toast.LENGTH_LONG).show()
            return
        }

        try {
            // Open Android's system package installer using the DownloadManager content URI.
            // Target SDK 25 uses the legacy unknown-sources compatibility path.
            val readFlag = Intent.FLAG_GRANT_READ_URI_PERMISSION
            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(apkUri, "application/vnd.android.package-archive")
                addFlags(readFlag or Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                if (apkUri.scheme == "content") {
                    clipData = ClipData.newUri(contentResolver, "MiHD Store APK", apkUri)
                }
            }
            startActivity(installIntent)
        } catch (e: Exception) {
            Toast.makeText(
                this,
                "Không mở được bộ cài đặt Android: ${e.message}",
                Toast.LENGTH_LONG
            ).show()
        }
    }

    inner class StoreBridge {
        @JavascriptInterface
        fun getAppsJson(): String {
            return try {
                if (cacheFile.exists()) cacheFile.readText()
                else assets.open("apps.json").bufferedReader(Charsets.UTF_8).use { it.readText() }
            } catch (e: Exception) {
                val message = "Không thể đọc assets/apps.json: " +
                    (e.message ?: e.javaClass.simpleName)
                """{"__loadError":${JSONObject.quote(message)}}"""
            }
        }

        @JavascriptInterface
        fun saveCatalog(json: String) {
            try {
                cacheFile.writeText(json)
            } catch (_: Exception) {
            }
        }

        // Ghi nhớ vị trí trước khi mở trình cài đặt
        @JavascriptInterface
        fun saveState(state: String) {
            prefs.edit().putString("state", state)
                .putLong("time", System.currentTimeMillis()).commit()
        }

        @JavascriptInterface
        fun takeState(): String {
            val fresh = System.currentTimeMillis() - prefs.getLong("time", 0L) < 30 * 60 * 1000L
            val state = if (fresh) prefs.getString("state", "") ?: "" else ""
            prefs.edit().remove("state").remove("time").apply()
            return state
        }

        @JavascriptInterface
        fun exitApp() {
            runOnUiThread { finish() }
        }

        @JavascriptInterface
        fun startDownload(url: String): Long {
            return try {
                val uri = Uri.parse(url)
                if (uri.scheme != "https" && uri.scheme != "http") return -1L

                val rawName = uri.lastPathSegment ?: "application.apk"
                val safeName = ("MiHD-" + rawName)
                    .replace(Regex("[^A-Za-z0-9._-]"), "_")
                    .let { if (it.endsWith(".apk", true)) it else "$it.apk" }

                val request = DownloadManager.Request(uri)
                    .setTitle("MiHD Store")
                    .setDescription("Đang tải $rawName")
                    .setMimeType("application/vnd.android.package-archive")
                    .setNotificationVisibility(
                        DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED
                    )
                    .setAllowedOverMetered(true)
                    .setAllowedOverRoaming(false)
                    .setDestinationInExternalFilesDir(
                        this@MainActivity,
                        Environment.DIRECTORY_DOWNLOADS,
                        safeName
                    )

                val manager = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
                manager.enqueue(request).also { lastDownloadId = it }
            } catch (e: Exception) {
                -1L
            }
        }

        @JavascriptInterface
        fun installDownloadedApk(id: Long) {
            runOnUiThread {
                openDownloadedApk(id)
            }
        }

        @JavascriptInterface
        fun getDownloadStatus(id: Long): String {
            return try {
                val manager = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
                val cursor = manager.query(DownloadManager.Query().setFilterById(id))
                cursor?.use {
                    if (!it.moveToFirst()) {
                        return JSONObject().put("status", "FAILED")
                            .put("reason", "DOWNLOAD_NOT_FOUND").toString()
                    }

                    val status = it.getInt(
                        it.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)
                    )
                    val downloaded = it.getLong(
                        it.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)
                    )
                    val total = it.getLong(
                        it.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES)
                    )
                    val reason = it.getInt(
                        it.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON)
                    )
                    val statusName = when (status) {
                        DownloadManager.STATUS_PENDING -> "PENDING"
                        DownloadManager.STATUS_RUNNING -> "RUNNING"
                        DownloadManager.STATUS_PAUSED -> "PAUSED"
                        DownloadManager.STATUS_SUCCESSFUL -> "SUCCESSFUL"
                        DownloadManager.STATUS_FAILED -> "FAILED"
                        else -> "UNKNOWN"
                    }
                    val progress = if (total > 0L) {
                        ((downloaded * 100L) / total).toInt().coerceIn(0, 100)
                    } else 0

                    JSONObject()
                        .put("status", statusName)
                        .put("progress", progress)
                        .put("downloaded", downloaded)
                        .put("total", total)
                        .put("reason", reason)
                        .toString()
                } ?: JSONObject().put("status", "FAILED").toString()
            } catch (e: Exception) {
                JSONObject().put("status", "FAILED")
                    .put("reason", e.message ?: "UNKNOWN").toString()
            }
        }

        @JavascriptInterface
        fun cancelDownload(id: Long) {
            try {
                val manager = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
                manager.remove(id)
                if (lastDownloadId == id) lastDownloadId = -1L
            } catch (_: Exception) {
            }
        }
    }

    override fun onBackPressed() {
        web.evaluateJavascript("window.mihdBack && window.mihdBack()", null)
    }

    override fun onDestroy() {
        try {
            unregisterReceiver(downloadReceiver)
        } catch (_: Exception) {
        }
        web.destroy()
        super.onDestroy()
    }
}
