// Written by libs/texts/generate.mjs from en.json and de.json. Change those, then run `mise run //libs/texts:generate`.

package de.boppin

/**
 * Each refusal's text and the value names it holds, in the string resource's order: sorted, as `%1$s`, `%2$s`. A code
 * missing here is unknown to this boppin app.
 */
internal val refusalTexts: Map<String, Pair<Int, List<String>>> =
    mapOf(
        "emptyPasteBox" to (R.string.emptyPasteBox to emptyList()),
        "notALink" to (R.string.notALink to emptyList()),
        "unknownSite" to (R.string.unknownSite to emptyList()),
        "notASourceMusicApp" to (R.string.notASourceMusicApp to listOf("musicApp")),
        "boppinLinkNotABop" to (R.string.boppinLinkNotABop to emptyList()),
        "noSuchBop" to (R.string.noSuchBop to emptyList()),
        "notASong" to (R.string.notASong to emptyList()),
        "notASongLink" to (R.string.notASongLink to listOf("musicApp")),
        "musicAppShortLinkNotASong" to (R.string.musicAppShortLinkNotASong to emptyList()),
        "musicAppHasNoSong" to (R.string.musicAppHasNoSong to listOf("musicApp")),
        "isrcNotFound" to (R.string.isrcNotFound to listOf("isrc")),
        "songNotFound" to (R.string.songNotFound to emptyList()),
        "musicAppNotAnswering" to (R.string.musicAppNotAnswering to emptyList()),
        "lookFailed" to (R.string.lookFailed to emptyList()),
        "noSuchEndpoint" to (R.string.noSuchEndpoint to emptyList()),
        "appTooOld" to (R.string.appTooOld to emptyList()),
        "noConnection" to (R.string.noConnection to emptyList()),
        "songSearchShort" to (R.string.songSearchShort to listOf("letters")),
        "songSearchLimit" to (R.string.songSearchLimit to emptyList()),
        "songSearchDown" to (R.string.songSearchDown to emptyList()),
    )
