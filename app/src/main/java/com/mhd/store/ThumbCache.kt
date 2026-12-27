package com.mhd.store

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/** Thu nhỏ thumbnail tải từ mạng và lưu đệm để lần mở sau không phải tải lại. */
class ThumbCache(private val dir: File) {

    fun intercept(uri: Uri): WebResourceResponse? {
        if (uri.scheme != "https") return null
        val path = uri.path?.lowercase() ?: return null
        if (listOf(".png", ".jpg", ".jpeg", ".webp").none { path.endsWith(it) }) return null

        val address = uri.toString()
        val file = File(dir, hash(address))
        // Việc tải chỉ diễn ra khi WebView bắt đầu đọc, nên nhiều ảnh tải song song được
        val stream = object : InputStream() {
            private val source by lazy { open(address, file) }
            override fun read(): Int = source.read()
            override fun read(b: ByteArray, off: Int, len: Int): Int = source.read(b, off, len)
            override fun available(): Int = 0
            override fun close() = source.close()
        }
        return WebResourceResponse("image/png", null, stream)
    }

    private fun open(address: String, file: File): InputStream {
        val fresh = file.exists() && System.currentTimeMillis() - file.lastModified() < MAX_AGE
        if (fresh) return file.inputStream()
        return try {
            val connection = URL(address).openConnection() as HttpURLConnection
            connection.connectTimeout = 10000
            connection.readTimeout = 10000
            val bytes = try {
                check(connection.responseCode == 200)
                connection.inputStream.use { it.readBytes() }
            } finally {
                connection.disconnect()
            }
            val small = shrink(bytes)
            save(file, small)
            ByteArrayInputStream(small)
        } catch (_: Throwable) {
            // Mất mạng: dùng bản cũ nếu có
            if (file.exists()) file.inputStream() else ByteArrayInputStream(ByteArray(0))
        }
    }

    private fun shrink(bytes: ByteArray): ByteArray {
        val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
        if (options.outWidth <= MAX_WIDTH) return bytes

        options.inSampleSize = 1
        while (options.outWidth / (options.inSampleSize * 2) >= MAX_WIDTH) options.inSampleSize *= 2
        options.inJustDecodeBounds = false
        val decoded = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options) ?: return bytes
        val height = (decoded.height * MAX_WIDTH / decoded.width).coerceAtLeast(1)
        val scaled = Bitmap.createScaledBitmap(decoded, MAX_WIDTH, height, true)
        val output = ByteArrayOutputStream()
        scaled.compress(Bitmap.CompressFormat.PNG, 100, output)
        if (scaled !== decoded) decoded.recycle()
        scaled.recycle()
        return output.toByteArray()
    }

    private fun save(file: File, bytes: ByteArray) {
        try {
            dir.mkdirs()
            val temp = File.createTempFile("thumb", null, dir)
            temp.writeBytes(bytes)
            if (!temp.renameTo(file)) temp.delete()
        } catch (_: Exception) {
        }
    }

    private fun hash(text: String): String =
        MessageDigest.getInstance("SHA-1").digest(text.toByteArray())
            .joinToString("") { "%02x".format(it.toInt() and 0xff) }

    private companion object {
        const val MAX_WIDTH = 360
        const val MAX_AGE = 7L * 24 * 60 * 60 * 1000
    }
}
