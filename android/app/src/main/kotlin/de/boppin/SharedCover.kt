package de.boppin

import android.content.Context
import android.net.Uri
import java.io.File
import java.io.InputStream
import kotlin.time.Duration.Companion.milliseconds
import kotlinx.coroutines.withTimeoutOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response

class SharedCover(context: Context, private val client: OkHttpClient = covers, private val maxBytes: Long = MAX_BYTES) {
    private val app = context.applicationContext

    suspend fun of(bop: Bop): Uri? {
        val address = bop.cover ?: return null
        if (!LinkOut.isWebUrl(address)) return null
        return withTimeoutOrNull(WAIT) { fetch(address, bop.id) }
    }

    private suspend fun fetch(address: String, id: String): Uri? {
        val request =
            try {
                Request.Builder().url(address).header("User-Agent", Boppin.USER_AGENT).build()
            } catch (_: IllegalArgumentException) {
                return null
            }
        return client.newCall(request).answered { save(it, id) }
    }

    private fun save(response: Response, id: String): Uri? {
        val type = response.body.contentType()?.let { "${it.type}/${it.subtype}" }
        val extension = CoverProvider.EXTENSIONS.entries.firstOrNull { it.value == type }?.key
        if (!response.isSuccessful || extension == null || response.body.contentLength() > maxBytes) return null
        val safeId = id.filter { it in 'a'..'z' || it in 'A'..'Z' || it in '0'..'9' }
        if (safeId.isEmpty()) return null
        val folder = CoverProvider.folder(app)
        val name = "$safeId.$extension"
        val target = File(folder, name)
        val temp = File.createTempFile("cover-", ".tmp", folder)
        var renamed = false
        try {
            if (!copyBounded(response.body.byteStream(), temp)) return null
            synchronized(cacheLock) {
                if (!temp.renameTo(target)) {
                    target.delete()
                    if (!temp.renameTo(target)) return null
                }
                renamed = true
                cleanupOld(folder, keep = target)
            }
        } finally {
            if (!renamed) temp.delete()
        }
        return CoverProvider.address(app, name)
    }

    private fun copyBounded(input: InputStream, dest: File): Boolean {
        val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
        var total = 0L
        dest.outputStream().use { out ->
            while (true) {
                val read = input.read(buffer)
                if (read < 0) return true
                total += read
                if (total > maxBytes) return false
                out.write(buffer, 0, read)
            }
        }
    }

    private fun cleanupOld(folder: File, keep: File) {
        val staleBefore = System.currentTimeMillis() - STALE_TEMP_MS
        folder.listFiles()?.forEach { file ->
            if (file == keep) return@forEach
            if (!file.name.endsWith(".tmp") || file.lastModified() < staleBefore) file.delete()
        }
    }

    companion object {
        val WAIT = Look.Times.secondShareSheetCover.milliseconds
        internal const val MAX_BYTES = 10L * 1024 * 1024
        private const val STALE_TEMP_MS = 60_000L

        private val cacheLock = Any()
        private val covers = OkHttpClient.Builder().followSslRedirects(false).build()
    }
}
