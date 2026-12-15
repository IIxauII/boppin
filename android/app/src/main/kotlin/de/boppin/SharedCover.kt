package de.boppin

import android.content.Context
import android.net.Uri
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import okhttp3.Call
import okhttp3.Callback
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import java.io.File
import java.io.IOException
import kotlin.coroutines.resume
import kotlin.time.Duration.Companion.milliseconds

/**
 * The song's cover for a share sheet's header: fetched from the music app's server into the boppin app's cache, and
 * handed to the sheet as a content address [CoverProvider] serves. A cover that hasn't come within [WAIT] is left out,
 * so the sheet opens a moment late at most, never without the link.
 */
class SharedCover(context: Context, private val client: OkHttpClient = covers) {
    private val app = context.applicationContext

    /** Null for a bop with no cover, or one that didn't come in time. */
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
        val call = client.newCall(request)
        return suspendCancellableCoroutine { continuation ->
            continuation.invokeOnCancellation { call.cancel() }
            call.enqueue(
                object : Callback {
                    override fun onFailure(call: Call, e: IOException) {
                        continuation.resume(null)
                    }

                    override fun onResponse(call: Call, response: Response) {
                        val saved =
                            try {
                                response.use { save(it, id) }
                            } catch (_: IOException) {
                                null
                            }
                        continuation.resume(saved)
                    }
                },
            )
        }
    }

    /** One cover at a time: the one shared before goes, as no sheet still reads it. */
    private fun save(response: Response, id: String): Uri? {
        val type = response.body.contentType()?.let { "${it.type}/${it.subtype}" }
        val extension = CoverProvider.EXTENSIONS.entries.firstOrNull { it.value == type }?.key
        if (!response.isSuccessful || extension == null) return null
        val folder = CoverProvider.folder(app)
        folder.listFiles()?.forEach { it.delete() }
        val name = "${id.filter { it in 'a'..'z' || it in 'A'..'Z' || it in '0'..'9' }}.$extension"
        File(folder, name).outputStream().use { response.body.byteStream().copyTo(it) }
        return CoverProvider.address(app, name)
    }

    companion object {
        /** As long as iOS's Share card waits for its cover. */
        val WAIT = 600.milliseconds

        private val covers = OkHttpClient()
    }
}
