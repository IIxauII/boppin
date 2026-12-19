package de.boppin

import java.io.File
import kotlinx.serialization.KSerializer
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SentAnswersTest {
    private val json = Json { ignoreUnknownKeys = true }

    private val files: List<String> =
        Answers.libs.listFiles().orEmpty()
            .flatMap { File(it, "answers").walkTopDown() }
            .filter { it.extension == "json" }
            .map { it.relativeTo(Answers.libs).invariantSeparatorsPath }
            .sorted()

    private fun typeOf(file: JsonObject): KSerializer<*>? {
        val address = file.getValue("request").jsonPrimitive.content.substringAfter(" ")
        return when {
            "message" in file -> SentLiveLinksMessage.serializer()
            "body" !in file || address == "/api/v1/paste" -> null
            file.getValue("status").jsonPrimitive.int >= 400 -> SentRefusalAnswer.serializer()
            address == "/api/v1/music-apps" -> SentMusicAppsAnswer.serializer()
            address == "/api/v1/suggestions" -> SentSuggestionsAnswer.serializer()
            address.startsWith("/api/v1/bops") -> SentBopAnswer.serializer()
            else -> error("no type for what $address answers")
        }
    }

    private fun body(path: String): JsonObject = Answers.file(path).getValue("body").jsonObject

    @Test
    fun everyAnswerIsReadButTheWebsitesOwnAndNoAnswer() {
        val unread = files.filter { path ->
            val file = Answers.file(path)
            val type = typeOf(file)
            val answer = file["message"] ?: file["body"]
            if (type != null) {
                runCatching { json.decodeFromString(type, answer.toString()) }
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

    @Test
    fun anUnknownFieldIsPassedBy() {
        val answer =
            json.decodeFromString<SentBopAnswer>(body("bop/answers/by-hand/v1/bops/unknown-field.json").toString())
        assertEquals("Never Gonna Give You Up", answer.bop.title)
        assertEquals(listOf("spotify", "deezer"), answer.bop.musicApps.map { it.id })
    }

    @Test
    fun aMissingAlbumOrCoverIsNone() {
        val bopAnswer = body("bop/answers/saved/v1/bops/new-song.json")
        val bop = bopAnswer.getValue("bop").jsonObject
        val withoutThem = JsonObject(bopAnswer + ("bop" to JsonObject(bop - "album" - "cover")))
        val read = json.decodeFromString<SentBopAnswer>(withoutThem.toString()).bop
        assertNull(read.album)
        assertNull(read.cover)

        val words = body("paste/answers/saved/v1/suggestions/words.json")
        val songs = words.getValue("songs").jsonArray.map { JsonObject(it.jsonObject - "album" - "cover") }
        val suggestions =
            json.decodeFromString<SentSuggestionsAnswer>(JsonObject(words + ("songs" to JsonArray(songs))).toString())
        assertEquals(songs.size, suggestions.songs.size)
        assertEquals(setOf(null to null), suggestions.songs.map { it.album to it.cover }.toSet())
    }

    @Test
    fun anUnknownCodeKindOrMusicAppIsText() {
        val refusal =
            json.decodeFromString<SentRefusalAnswer>(body("paste/answers/by-hand/v1/unknown-code.json").toString())
        assertEquals("aCodeNoAppKnows", refusal.refusal.code)

        val musicApps =
            json.decodeFromString<SentBopAnswer>(
                body("bop/answers/by-hand/v1/bops/unknown-music-app.json").toString()
            ).bop.musicApps
        assertEquals("napster", musicApps[1].id)

        val newKind = JsonPrimitive("aKindNoAppKnows")
        val none = body("paste/answers/saved/v1/suggestions/none-found.json")
        val suggestions =
            json.decodeFromString<SentSuggestionsAnswer>(JsonObject(none + ("kind" to newKind)).toString())
        assertEquals("aKindNoAppKnows", suggestions.kind)

        val hint =
            json.decodeFromString<SentPasteInstead>("""{"kind":"aKindNoAppKnows","musicApps":[]}""")
        assertEquals("aKindNoAppKnows", hint.kind)
    }
}
