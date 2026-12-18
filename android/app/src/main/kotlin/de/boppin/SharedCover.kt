package de.boppin

import android.content.Context
import android.net.Uri
import java.io.File
import kotlin.time.Duration.Companion.milliseconds
import kotlinx.coroutines.withTimeoutOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response

class SharedCover(context: Context, private val client: OkHttpClient = covers) {
    private val app = context.applicationContext

    suspend fun of(bop: Bop): Uri? {
        val address = bop.cover ?: return null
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
        if (!response.isSuccessful || extension == null) return null
        val folder = CoverProvider.folder(app)
        // No share sheet still reads the cover shared before.
        folder.listFiles()?.forEach { it.delete() }
        val name = "${id.filter { it in 'a'..'z' || it in 'A'..'Z' || it in '0'..'9' }}.$extension"
        File(folder, name).outputStream().use { response.body.byteStream().copyTo(it) }
        return CoverProvider.address(app, name)
    }

    companion object {
        val WAIT = Look.Times.secondShareSheetCover.milliseconds

        private val covers = OkHttpClient()
    }
}
