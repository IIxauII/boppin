// Written by `mise run //tools:answer-types` from libs/<subject>/src/answers.ts: a change goes there.
@file:UseSerializers(SentInt::class, SentBoolean::class)

package de.boppin

import kotlinx.serialization.*
import kotlinx.serialization.json.*
import kotlinx.serialization.descriptors.*
import kotlinx.serialization.encoding.*

@Serializable
data class SentBopAnswer (
    val bop: SentBop,
    val looking: Boolean
)

@Serializable
data class SentBop (
    val album: String? = null,
    val artist: String,
    val cover: String? = null,
    val id: String,
    val musicApps: List<SentMusicAppLink>,
    val shortLink: String,
    val shown: Int,
    val title: String
)

@Serializable
data class SentMusicAppLink (
    val id: String,
    val name: String,
    val real: Boolean,
    val url: String
)

@Serializable
data class SentLiveLinksMessage (
    val links: List<SentLiveLink>,
    val type: SentLiveLinksMessageType
)

@Serializable
data class SentLiveLink (
    val id: String,
    val url: String
)

@Serializable
enum class SentLiveLinksMessageType(val value: String) {
    @SerialName("link") Link("link"),
    @SerialName("snapshot") Snapshot("snapshot");
}

@Serializable
data class SentLiveLinksDone (
    val type: SentLiveLinksDoneType
)

@Serializable
enum class SentLiveLinksDoneType(val value: String) {
    @SerialName("done") Done("done");
}

@Serializable
data class SentMusicAppsAnswer (
    val musicApps: List<SentMusicApp>,
    val shown: Int
)

@Serializable
data class SentMusicApp (
    val id: String,
    val name: String
)

@Serializable
data class SentSuggestionsAnswer (
    val kind: String,
    val songs: List<SentSuggestion>
)

@Serializable
data class SentSuggestion (
    val album: String? = null,
    val artist: String,
    val cover: String? = null,
    val link: String,
    val title: String
)

@Serializable
data class SentRefusalAnswer (
    val refusal: SentRefusal
)

@Serializable
data class SentRefusal (
    val canRetry: Boolean,
    val code: String,
    val pasteInstead: SentPasteInstead?,
    val values: Map<String, String>
)

@Serializable
data class SentPasteInstead (
    val kind: String,
    val musicApps: List<SentMusicApp>
)
