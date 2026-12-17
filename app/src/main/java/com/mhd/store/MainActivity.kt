package com.mhd.store

import android.app.Activity
import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Bundle
import android.os.Environment
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast

class MainActivity : Activity() {
    private lateinit var web: WebView
    private var lastDownloadId: Long = -1L

    private val downloadReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != DownloadManager.ACTION_DOWNLOAD_COMPLETE) return
            val id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L)
            if (id != lastDownloadId) return
            val manager = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
            val apkUri = manager.getUriForDownloadedFile(id)
            if (apkUri != null) {
                try {
                    val install = Intent(Intent.ACTION_VIEW).apply {
                        setDataAndType(apkUri, "application/vnd.android.package-archive")
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    startActivity(install)
                } catch (_: Exception) {
                    Toast.makeText(this@MainActivity, "Không mở được trình cài đặt APK", Toast.LENGTH_LONG).show()
                }
            } else {
                Toast.makeText(this@MainActivity, "Tải APK thất bại. Hãy kiểm tra kết nối mạng.", Toast.LENGTH_LONG).show()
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
        registerReceiver(downloadReceiver, IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE))
    }

    inner class StoreBridge {
        @JavascriptInterface
        fun getAppsJson(): String {
            return try {
                assets.open("apps.json").bufferedReader(Charsets.UTF_8).use { it.readText() }
            } catch (e: Exception) {
                val message = "Không thể đọc assets/apps.json: " + (e.message ?: e.javaClass.simpleName)
                """{"__loadError":${org.json.JSONObject.quote(message)}}"""
            }
        }

        @JavascriptInterface
        fun installApk(url: String) {
            runOnUiThread {
                try {
                    if (android.os.Build.VERSION.SDK_INT >= 26 && !packageManager.canRequestPackageInstalls()) {
                        Toast.makeText(this@MainActivity, "Hãy cho phép MiHD Store cài ứng dụng không rõ nguồn gốc", Toast.LENGTH_LONG).show()
                        startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName")))
                        return@runOnUiThread
                    }
                    val uri = Uri.parse(url)
                    val request = DownloadManager.Request(uri)
                        .setTitle("MiHD Store")
                        .setDescription("Đang tải ${uri.lastPathSegment ?: "ứng dụng"}")
                        .setMimeType("application/vnd.android.package-archive")
                        .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                        .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, "MiHD-" + (uri.lastPathSegment ?: "app.apk"))
                    lastDownloadId = (getSystemService(DOWNLOAD_SERVICE) as DownloadManager).enqueue(request)
                    Toast.makeText(this@MainActivity, "Đã bắt đầu tải APK", Toast.LENGTH_SHORT).show()
                } catch (e: Exception) {
                    Toast.makeText(this@MainActivity, "Không thể tải APK: ${e.message}", Toast.LENGTH_LONG).show()
                }
            }
        }
    }

    override fun onBackPressed() {
        web.evaluateJavascript("window.mihdBack && window.mihdBack()", null)
    }

    override fun onDestroy() {
        try { unregisterReceiver(downloadReceiver) } catch (_: Exception) {}
        web.destroy()
        super.onDestroy()
    }
}
