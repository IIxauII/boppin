package de.boppin

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull

/** Reading the Worker's answers field by field: a field of the wrong kind is null, as a missing one is. */
internal fun jsonObject(body: String): JsonObject? =
    try {
        Json.parseToJsonElement(body) as? JsonObject
    } catch (_: IllegalArgumentException) {
        null
    }

internal fun JsonObject.text(key: String): String? = (this[key] as? JsonPrimitive)?.takeIf { it.isString }?.content

internal fun JsonObject.boolean(key: String): Boolean? = (this[key] as? JsonPrimitive)?.takeUnless { it.isString }?.booleanOrNull

internal class NullableText(val text: String?)

/** The text at `key`, null inside when it is null or left out; null itself when it is anything else, not boppin's. */
internal fun JsonObject.nullableText(key: String): NullableText? =
    when (val value = this[key]) {
        null, JsonNull -> NullableText(null)
        is JsonPrimitive -> if (value.isString) NullableText(value.content) else null
        else -> null
    }
