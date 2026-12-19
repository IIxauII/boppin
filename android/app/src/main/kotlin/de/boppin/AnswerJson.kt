package de.boppin

import kotlinx.serialization.KSerializer
import kotlinx.serialization.SerializationException
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.JsonTransformingSerializer

internal val answerJson = Json { ignoreUnknownKeys = true }

internal inline fun <reified Sent : Any> sent(body: String): Sent? = try {
    answerJson.decodeFromString<Sent>(body)
} catch (_: IllegalArgumentException) {
    null
}

internal object SentInt : UnquotedSerializer<Int>(Int.serializer())

internal object SentBoolean : UnquotedSerializer<Boolean>(Boolean.serializer())

/** The built-in serializers read "5" and "true" in quotes too, which the schemas refuse. */
internal abstract class UnquotedSerializer<T : Any>(type: KSerializer<T>) : JsonTransformingSerializer<T>(type) {
    override fun transformDeserialize(element: JsonElement): JsonElement {
        // Without the first half, a list here ends in an IndexOutOfBoundsException, which `sent` doesn't catch.
        if (element !is JsonPrimitive || element.isString) throw SerializationException("no number, true or false")
        return element
    }
}
