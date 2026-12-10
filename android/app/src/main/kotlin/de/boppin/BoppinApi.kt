package de.boppin

import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import okhttp3.Call
import okhttp3.Callback
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import java.io.IOException
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resume

/** The Worker's API, as the boppin app and its Share entry call it. `base` is boppin.de, or the stand-in in a Screens run. */
class BoppinApi(
    base: String,
    private val client: OkHttpClient = shared,
) {
    private val base = base.trimEnd('/')

    /**
     * Makes the bop for `text` as it came: a link, an ISRC, or the text a music app shares with a link in it. The
     * text goes in the body, never the address, and is never logged: shared text often names the sharer.
     */
    suspend fun makeBop(text: String): PasteOutcome {
        val body = JsonObject(mapOf("text" to JsonPrimitive(text))).toString().toRequestBody(JSON)
        val answered = answer(request("api/v1/bops").post(body).build()) ?: return PasteOutcome.Refused(Refusal.noConnection)
        return pasteOutcome(answered)
    }

    /** The music apps a person picks their Saved music app from, in the Worker's order for their country. */
    suspend fun musicApps(): MusicAppsOutcome {
        val answered = answer(request("api/v1/music-apps").get().build()) ?: return MusicAppsOutcome.Refused(Refusal.noConnection)
        return musicAppsOutcome(answered)
    }

    private fun request(path: String): Request.Builder =
        Request.Builder()
            .url("$base/$path")
            .header("Accept", "application/json")
            .header("User-Agent", Boppin.USER_AGENT)

    /** The answer's body, whatever its status; null when the Worker didn't answer at all. */
    private suspend fun answer(request: Request): String? {
        val call = client.newCall(request)
        return suspendCancellableCoroutine { continuation ->
            continuation.invokeOnCancellation { call.cancel() }
            call.enqueue(
                object : Callback {
                    override fun onFailure(call: Call, e: IOException) {
                        continuation.resume(null)
                    }

                    override fun onResponse(call: Call, response: Response) {
                        val body =
                            try {
                                response.use { it.body.string() }
                            } catch (_: IOException) {
                                null
                            }
                        continuation.resume(body)
                    }
                },
            )
        }
    }

    private companion object {
        val JSON = "application/json".toMediaType()

        // A paste can wait on a music app that is slow to answer, as the Worker waits on it: OkHttp's 10 s would end
        // it early. 60 s, as iOS's URLSession waits.
        val shared: OkHttpClient =
            OkHttpClient.Builder()
                .readTimeout(60, TimeUnit.SECONDS)
                .callTimeout(60, TimeUnit.SECONDS)
                .build()
    }
}
