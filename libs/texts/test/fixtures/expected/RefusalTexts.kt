// Written by libs/texts/generate.mjs from en.json and de.json. Change those, then run `mise run //libs/texts:generate`.

package de.boppin

/**
 * Each refusal's text and the value names it holds, in the string resource's order: sorted, as `%1$s`, `%2$s`. A code
 * missing here is unknown to this boppin app.
 */
internal val refusalTexts: Map<String, Pair<Int, List<String>>> =
    mapOf(
        "tooLate" to (R.string.tooLate to listOf("musicApp", "song")),
        "noAnswer" to (R.string.noAnswer to emptyList()),
    )
