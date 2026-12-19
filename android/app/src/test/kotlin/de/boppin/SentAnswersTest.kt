package de.boppin

import java.io.File
import kotlinx.serialization.KSerializer
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Test

class SentAnswersTest {
    private val files: List<String> =
        Answers.libs.listFiles().orEmpty()
            .flatMap { File(it, "answers").walkTopDown() }
            .filter { it.extension == "json" }
            .map { it.relativeTo(Answers.libs).invariantSeparatorsPath }
            .sorted()

    private fun typeOf(file: JsonObject): KSerializer<*>? {
        val address = file.getValue("request").jsonPrimitive.content.substringAfter(" ")
        return when {
            file["message"]?.jsonObject?.keys == setOf("type") -> SentLiveLinksDone.serializer()
            "message" in file -> SentLiveLinksMessage.serializer()
            "body" !in file || address == "/api/v1/paste" -> null
            file.getValue("status").jsonPrimitive.int >= 400 -> SentRefusalAnswer.serializer()
            address == "/api/v1/music-apps" -> SentMusicAppsAnswer.serializer()
            address == "/api/v1/suggestions" -> SentSuggestionsAnswer.serializer()
            address.startsWith("/api/v1/bops") -> SentBopAnswer.serializer()
            else -> error("no type for what $address answers")
        }
    }

    @Test
    fun everyAnswerIsReadButTheWebsitesOwnAndNoAnswer() {
        val unread = files.filter { path ->
            val file = Answers.file(path)
            val type = typeOf(file)
            val answer = file["message"] ?: file["body"]
            if (type != null) {
                runCatching { answerJson.decodeFromString(type, answer.toString()) }
                    .onFailure { throw AssertionError("$path: ${it.message}", it) }
            }
            type == null
        }
        assertEquals(
            listOf(
                "bop/answers/by-hand/v1/bops/read/no-answer.json",
                "paste/answers/saved/v1/paste/music-app-not-answering.json",
                "paste/answers/saved/v1/paste/unknown-site.json"
            ),
            unread
        )
    }
}
