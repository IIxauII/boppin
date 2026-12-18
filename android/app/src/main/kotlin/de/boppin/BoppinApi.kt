package de.boppin

import java.io.IOException
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resume
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.buffer
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import okhttp3.Call
import okhttp3.Callback
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener

class BoppinApi(base: String, private val client: OkHttpClient = shared) {
    private val base = base.trimEnd('/')

    suspend fun makeBop(text: String): PasteOutcome {
        val answered = post("api/v1/bops", text) ?: return PasteOutcome.Refused(Refusal.noConnection)
        return pasteOutcome(answered)
    }

    suspend fun readBop(id: String): PasteOutcome {
        // Escaped, as an ID taken from a link may hold anything.
        val address = "$base/api/v1/bops".toHttpUrl().newBuilder().addPathSegment(id).build()
        val answered = answer(request(address).get().build()) ?: return PasteOutcome.Refused(Refusal.noConnection)
        return pasteOutcome(answered)
    }

    suspend fun musicApps(): MusicAppsOutcome {
        val answered =
            answer(request("api/v1/music-apps").get().build()) ?: return MusicAppsOutcome.Refused(Refusal.noConnection)
        return musicAppsOutcome(answered)
    }

    fun liveLinks(id: String): Flow<String> = callbackFlow {
        val socket =
            client.newWebSocket(
                request("api/v1/bops/$id/live").build(),
                object : WebSocketListener() {
                    override fun onMessage(webSocket: WebSocket, text: String) {
                        trySend(text)
                    }

                    override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                        webSocket.close(NORMAL_CLOSURE, null)
                        channel.close()
                    }

                    override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                        channel.close(t)
                    }
                }
            )
        awaitClose { socket.close(GOING_AWAY, null) }
    }.buffer(Channel.UNLIMITED)

    suspend fun suggestions(words: String): SuggestionsOutcome {
        val answered = post("api/v1/suggestions", words) ?: return SuggestionsOutcome.Refused(Refusal.noConnection)
        return suggestionsOutcome(answered)
    }

    /** The text goes in the body, as the address reaches the Worker's logs and shared text often names the sharer. */
    private suspend fun post(path: String, text: String): String? {
        val body = JsonObject(mapOf("text" to JsonPrimitive(text))).toString().toRequestBody(JSON)
        return answer(request(path).post(body).build())
    }

    private fun request(path: String): Request.Builder = request("$base/$path".toHttpUrl())

    private fun request(address: HttpUrl): Request.Builder = Request.Builder()
        .url(address)
        .header("Accept", "application/json")
        .header("User-Agent", Boppin.USER_AGENT)

    private suspend fun answer(request: Request): String? = client.newCall(request).answered { it.body.string() }

    private companion object {
        val JSON = "application/json".toMediaType()
        const val NORMAL_CLOSURE = 1000
        const val GOING_AWAY = 1001

        // OkHttp's 10 s would end a paste while the Worker still waits on a slow music app: 60 s, as iOS's URLSession.
        val shared: OkHttpClient =
            OkHttpClient.Builder()
                .readTimeout(60, TimeUnit.SECONDS)
                .callTimeout(60, TimeUnit.SECONDS)
                .build()
    }
}

internal suspend fun <T : Any> Call.answered(read: (Response) -> T?): T? = suspendCancellableCoroutine { continuation ->
    continuation.invokeOnCancellation { cancel() }
    enqueue(
        object : Callback {
            override fun onFailure(call: Call, e: IOException) {
                continuation.resume(null)
            }

            override fun onResponse(call: Call, response: Response) {
                val answer =
                    try {
                        response.use(read)
                    } catch (_: IOException) {
                        null
                    }
                continuation.resume(answer)
            }
        }
    )
}
