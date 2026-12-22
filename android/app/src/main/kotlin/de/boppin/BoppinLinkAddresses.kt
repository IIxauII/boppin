// Written by `mise run //libs/bop:addresses` from libs/bop/src/boppin-link-addresses.ts: a change goes there.
package de.boppin

object BoppinLinkAddresses {
    const val HOST = "boppin.de"
    const val BOP_PAGE_FOLDER = "s"
    const val SHARE_ID_LENGTH = 8
    val BROWSER_MEANING: Set<String> = setOf("music-app", "made", "show")
    val NEVER_AUTO_OPENS: Set<String> = setOf("music-app", "made", "show", "waited")
}
