package de.boppin

import java.io.File
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer

object Answers {
    val libs = File(checkNotNull(System.getProperty("boppin.libs")) { "no boppin.libs: run the tests with Gradle" })

    fun file(path: String): JsonObject = Json.parseToJsonElement(File(libs, path).readText()).jsonObject

    fun files(folder: String): List<String> = checkNotNull(File(libs, folder).listFiles()) { "no folder $folder" }
        .filter { it.isFile && it.name.endsWith(".json") }
        .map { "$folder/${it.name}" }
        .sorted()

    fun musicApps(): MusicAppsOutcome =
        musicAppsOutcome(file("catalog/answers/saved/v1/music-apps/DE.json").getValue("body").toString())

    fun message(path: String): String = file(path).getValue("message").toString()

    fun response(path: String): MockResponse {
        val file = file(path)
        return response(file.getValue("status").jsonPrimitive.int, file.getValue("body").toString())
    }

    fun response(status: Int, body: String, contentType: String = "application/json"): MockResponse =
        MockResponse.Builder().code(status).addHeader("Content-Type", contentType).body(body).build()

    fun <T> serving(answer: MockResponse, block: suspend (BoppinApi, MockWebServer) -> T): T {
        val server = MockWebServer()
        server.start()
        try {
            repeat(4) { server.enqueue(answer) }
            return runBlocking { block(BoppinApi(server.url("/").toString()), server) }
        } finally {
            server.close()
        }
    }

    fun paste(path: String, text: String = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"): PasteOutcome =
        serving(response(path)) { api, _ -> api.makeBop(text) }

    fun read(path: String): PasteOutcome = serving(response(path)) { api, _ -> api.readBop("Ab3dE9xZ") }

    fun bop(path: String): Bop = (paste(path) as? PasteOutcome.Made ?: error("$path refused")).bop

    fun suggestions(file: String): SuggestionsOutcome = suggestionsAt("paste/answers/saved/v1/suggestions/$file")

    fun suggestionsAt(path: String): SuggestionsOutcome =
        serving(response(path)) { api, _ -> api.suggestions("blinding lights") }

    fun suggestionsRefusal(file: String): Refusal =
        (suggestions(file) as? SuggestionsOutcome.Refused ?: error("$file found songs")).refusal

    fun refusal(path: String): Refusal =
        (paste(path, "https://tidal.com/track/1") as? PasteOutcome.Refused ?: error("$path made a bop")).refusal
}
