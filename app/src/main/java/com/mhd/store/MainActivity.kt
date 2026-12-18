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
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import org.json.JSONObject

class MainActivity : Activity() {
    private lateinit var web: WebView

    @Volatile
    private var lastDownloadId: Long = -1L
    private var pendingInstallId: Long = -1L
    private var waitingForInstallPermission = false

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
        web.settings.domStorageEnabled = true
        web.settings.allowFileAccess = true
        web.webChromeClient = WebChromeClient()
        web.webViewClient = WebViewClient()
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

    private fun canInstallPackages(): Boolean {
        return Build.VERSION.SDK_INT < 26 || packageManager.canRequestPackageInstalls()
    }

    private fun continueInstallIfAllowed() {
        val id = pendingInstallId
        if (id < 0L) return

        if (!canInstallPackages()) {
            if (!waitingForInstallPermission) {
                waitingForInstallPermission = true
                Toast.makeText(
                    this,
                    "Cho phép MiHD Store cài ứng dụng để tiếp tục.",
                    Toast.LENGTH_LONG
                ).show()
                try {
                    startActivity(
                        Intent(
                            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:$packageName")
                        )
                    )
                } catch (_: Exception) {
                    waitingForInstallPermission = false
                }
            }
            return
        }

        waitingForInstallPermission = false
        val manager = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
        val apkUri = manager.getUriForDownloadedFile(id)
        if (apkUri == null) {
            Toast.makeText(this, "Không tìm thấy tệp APK đã tải.", Toast.LENGTH_LONG).show()
            pendingInstallId = -1L
            return
        }

        try {
            // Grant the system package installer read access to DownloadManager's content URI.
            val readFlag = Intent.FLAG_GRANT_READ_URI_PERMISSION
            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(apkUri, "application/vnd.android.package-archive")
                addFlags(readFlag or Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                clipData = ClipData.newUri(contentResolver, "MiHD Store APK", apkUri)
            }
            pendingInstallId = -1L
            startActivity(installIntent)
        } catch (e: Exception) {
            pendingInstallId = id
            Toast.makeText(
                this@MainActivity,
                "Không mở được bộ cài đặt Android: ${e.message}",
                Toast.LENGTH_LONG
            ).show()
        }
    }

    override fun onResume() {
        super.onResume()
        if (waitingForInstallPermission && canInstallPackages()) {
            continueInstallIfAllowed()
        }
    }

    inner class StoreBridge {
        @JavascriptInterface
        fun getAppsJson(): String {
            return try {
                assets.open("apps.json").bufferedReader(Charsets.UTF_8).use { it.readText() }
            } catch (e: Exception) {
                val message = "Không thể đọc assets/apps.json: " +
                    (e.message ?: e.javaClass.simpleName)
                """{"__loadError":${JSONObject.quote(message)}}"""
            }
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
                if (id < 0L) return@runOnUiThread
                pendingInstallId = id
                continueInstallIfAllowed()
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
